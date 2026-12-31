import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readDirectory } from '../dist/directory.js';
import { makeIndex, selectResults, distance } from '../dist/search.js';

const source = readFileSync(new URL('../dist/companies.csv', import.meta.url), 'utf8');
const rows = readDirectory(source);
const index = makeIndex(rows);
const search = (q, options) => selectResults(index.lookup(q), options);
const ids = (results) => results.map((hit) => hit.company.cin);
const stats = (key) => new Set(rows.map((row) => row[key]));

test('the input contains all records and no repeated CIN', () => {
  assert.deepEqual(
    [
      rows.length,
      stats('cin').size,
      stats('name').size,
      stats('state').size,
      stats('status').size,
      rows.filter((r) => r.former).length,
    ],
    [600, 600, 424, 10, 4, 90],
  );
  assert.throws(() => readDirectory(source + '\n' + source.split('\n')[1]));
  assert.throws(() => readDirectory(source.replace('paid_up_capital_inr', 'capital')));
  assert.equal(
    readDirectory(source.replace('Chandika Textiles', '"Chandika, Textiles"'))[0].name,
    'Chandika, Textiles Private Limited',
  );
});
test('every current and former name returns all its CINs and preserves duplicates', () => {
  for (const key of ['name', 'former']) {
    for (const value of stats(key)) {
      if (!value) continue;
      const found = search(value);
      const expected = rows.filter((r) => r[key] === value);
      for (const r of expected) {
        assert.ok(ids(found).includes(r.cin), value + ' ' + r.cin);
      }
      if (key === 'name') assert.equal(found[0].company.name, value);
      assert.equal(found.length, new Set(ids(found)).size);
    }
  }
});
test('every CIN is first for its exact query and a one-character substitution', () => {
  for (const { cin } of rows) {
    assert.equal(search(cin)[0].company.cin, cin);
    const altered = cin.slice(0, -1) + (cin.endsWith('0') ? '1' : '0');
    assert.equal(search(altered)[0].company.cin, cin);
    assert.equal(search(altered)[0].close, true);
  }
});
test('abbreviations, case, old names, swaps, omissions and joined words', () => {
  for (const q of [
    'Everline Foods Pvt Ltd',
    'everline foods private limited',
    ' Everlyne Fods ',
    'everlinefoods',
  ]) {
    assert.equal(search(q)[0].field, 'former', q);
    assert.equal(search(q)[0].company.cin, 'U91543WB1991PTC100411', q);
  }
  assert.equal(distance('bluepaek', 'bluepeak', 1), 1);
  for (const q of [
    'Blue Peak Software',
    'Bluepaek Software',
    'Software Bluepeak',
    'BLUEPEAK SOFTWRE',
    'bluepeaksoftware',
  ]) {
    assert.ok(search(q)[0].company.name.startsWith('Bluepeak Software'), q);
  }
  assert.equal(search('Manhtan Logistcs').length, 7);
  assert.equal(search('Vasundra Chemcals').length, 5);
  assert.deepEqual(ids(search('Aarohan Infra (India) Private Limited')), [
    'U81513WB1996PTC161102',
    'U63509RJ2008PTC123427',
  ]);
  assert.deepEqual(ids(search('Aarohan Infra India Private Limited')), [
    'U63509RJ2008PTC123427',
    'U81513WB1996PTC161102',
  ]);
});
test('a full former name outranks a loose current match', () => {
  const matches = search('Rangoliya Steels Private Limited');
  assert.deepEqual(
    matches.map((h) => h.field),
    ['former', 'former', 'former', 'current'],
  );
});
test('partial, lowercase and formatted CIN, no guessing short serials', () => {
  for (const query of ['100411', 'u91543 wb-1991 ptc 100411', 'U91543WB1991PTC100141']) {
    assert.equal(search(query)[0].company.cin, 'U91543WB1991PTC100411');
  }
  assert.equal(search('100412').length, 0);
});
test('all 40 state/status combinations match independent CSV counts', () => {
  for (const state of stats('state'))
    for (const status of stats('status')) {
      const expected = rows.filter((c) => c.state === state && c.status === status);
      assert.deepEqual(ids(search('', { state, status })).sort(), expected.map((r) => r.cin).sort());
    }
});
test('same-name companies in the same state remain distinct', () => {
  const pair = search('Manthan Logistics', { state: 'Telangana' });
  assert.equal(pair.length, 2);
  assert.notEqual(pair[0].company.cin, pair[1].company.cin);
  assert.equal(index.similar(pair[0].company).length, 6);
  assert.equal(search('Everline Foods Pvt Ltd', { state: 'Gujarat' }).length, 0);
});
test('empty, punctuation, unrelated, extremely long and short searches', () => {
  assert.equal(search('   ').length, 600);
  for (const q of [
    '???',
    '      @',
    'x'.repeat(5000),
    'Google Chemicals',
    'Tata Motors',
    'zzzzz',
    'random Pvt. Ltd.',
  ]) {
    assert.equal(search(q).length, 0, q);
  }
  assert.ok(search('ma').some(({ company }) => company.name.startsWith('Manthan')));
  assert.ok(search('ma').every(({ company: c }) => [c.name, c.former].some((s) => s.startsWith('Ma'))));
});
test('sort choice is deterministic and independent of filters', () => {
  assert.equal(search('')[0].company.date, '2024-12-17');
  assert.equal(search('', { sort: 'oldest' })[0].company.date, '1985-01-05');
  assert.equal(search('', { sort: 'capital' })[0].company.capital, 49900000);
  assert.equal(search('', { sort: 'name' })[0].company.name, 'Aarohan Agro Limited');
});
test('typed states agree with the state menu, including multi-word labels', () => {
  for (const state of stats('state')) {
    assert.deepEqual(ids(search(state)), ids(search('', { state })));
    assert.deepEqual(ids(search('Agro ' + state)), ids(search('Agro', { state })));
  }
  assert.equal(search('Manthan Logistics Telangana').length, 2);
  assert.equal(search('CIN: U91543WB1991PTC100411')[0].company.cin, 'U91543WB1991PTC100411');
  assert.equal(search('AarohanAgroPvtLtd')[0].company.name, 'Aarohan Agro Private Limited');
});

test('dropping a letter from every distinct current and former brand still finds the record', () => {
  for (const key of ['name', 'former'])
    for (const name of stats(key)) {
      if (!name) continue;
      const typo = name.slice(0, 2) + name.slice(3);
      const found = ids(search(typo));
      for (const c of rows.filter((c) => c[key] === name)) assert.ok(found.includes(c.cin), typo);
    }
});
