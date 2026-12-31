// Small, deterministic search index. Only the original CSV values are displayed.
export const QUERY_LIMIT = 160;
const abbreviations = new Map([
  ['pvt', 'private'],
  ['p', 'private'],
  ['priv', 'private'],
  ['pvte', 'private'],
  ['ltd', 'limited'],
  ['limted', 'limited'],
  ['lmt', 'limited'],
  ['ltds', 'limited'],
]);
const legal = new Set(['private', 'limited', 'india', 'company', 'co']);
function normalize(value) {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
function parseName(text) {
  const raw = normalize(text);
  const words = raw
    .replace(/([a-z])((?:pvt|private)ltd|privatelimited)$/, '$1 private limited')
    .replace(/\b(?:pvtltd|privatelimited)$/, 'private limited')
    .split(' ')
    .filter(Boolean)
    .map((w) => (raw.length > 1 ? (abbreviations.get(w) ?? w) : w));
  const terms = words.filter((w) => !legal.has(w));
  const literal = text.trim().toLowerCase().replace(/\s+/g, ' ');
  return {
    literal,
    raw,
    full: words.join(' '),
    words,
    terms,
    core: terms.join(''),
    compact: words.join(''),
  };
}

// Bounded optimal string alignment. Adjacent transpositions cost one edit.
export function distance(a, b, limit) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  if (!a.length || !b.length) return Math.min(limit + 1, a.length + b.length);
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  let older = [],
    row = [];
  for (let i = 1; i <= a.length; i++) {
    row[0] = i;
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        row[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 2] === b[j - 1] && a[i - 1] === b[j - 2]) {
        row[j] = Math.min(row[j], older[j - 2] + 1);
      }
      minimum = Math.min(minimum, row[j]);
    }
    if (minimum > limit) return limit + 1;
    [older, previous, row] = [previous, row, older];
  }
  return Math.min(previous[b.length], limit + 1);
}

const phonetic = (word) =>
  word
    .replace(/ph/g, 'f')
    .replace(/ee|y/g, 'i')
    .replace(/(.)\1+/g, '$1');
const tolerance = (n) => (n < 4 ? 0 : n < 7 ? 1 : 2);

function wordCost(input, word) {
  if (input === word) return 0;
  if (word.startsWith(input)) return 1;
  if (input.length >= 4 && phonetic(input) === phonetic(word)) return 2;
  const edits = tolerance(input.length);
  if (edits) {
    const d = distance(input, word, edits);
    if (d <= edits) return 2 + d;
  }
  return Infinity;
}

// Each term has to match a different word. The dataset usually has a
// two-word core (brand and industry), so small permutations are inexpensive.
function matchWords(terms, words) {
  if (terms.length > words.length) return Infinity;
  if (terms.length === 0) return 0;
  let best = Infinity;
  for (let i = 0; i < words.length; i++) {
    const cost = wordCost(terms[0], words[i]);
    if (cost === Infinity) continue;
    const rest = words.slice();
    rest.splice(i, 1);
    best = Math.min(best, cost + matchWords(terms.slice(1), rest));
  }
  return best;
}

function scoreName(q, target) {
  // Lower is better. Full former names outrank loose current-name matches.
  if (q.literal === target.literal) return 0;
  if (q.raw === target.raw) return 0.25;
  if (q.full === target.full || q.compact === target.compact) return 1;
  if (!q.core) return q.words.every((w) => target.words.includes(w)) ? 25 : Infinity;
  const penalty = q.words.some((w) => legal.has(w) && !target.words.includes(w)) ? 3 : 0;
  if (q.core === target.core) return 5 + penalty;
  if (q.core.length >= 2 && target.core.startsWith(q.core)) return 15 + penalty;
  const cost = matchWords(q.terms, target.terms);
  if (cost < Infinity) return (cost <= 1 ? 18 : 32) + cost + penalty;
  // Recover a typo combined with an extra or missing space.
  if (q.core.length >= 6 && distance(q.core, target.core, 2) <= 2) return 42 + penalty;
  if (q.compact.length >= 8 && distance(q.compact, target.compact, 2) <= 2) return 46;
  if (q.core.length >= 4 && target.core.includes(q.core)) return 28 + penalty;
  return Infinity;
}

function scoreCin(value, cin) {
  if (value === cin) return 0;
  if (value.length >= 3 && cin.includes(value)) return 5;
  // Never guess a near match for a short number or an incomplete serial.
  if (value.length >= 19 && value.length <= 23) {
    const edits = distance(value, cin, 2);
    if (edits <= 2) return 30 + edits;
  }
  return Infinity;
}

export function makeIndex(records) {
  const states = [...new Set(records.map((c) => c.state))].map((state) => [state.toLowerCase(), state]);
  const names = new Map();
  const parse = (name) => {
    if (!names.has(name)) names.set(name, parseName(name));
    return names.get(name);
  };
  const index = records.map((company) => ({
    company,
    current: parse(company.name),
    former: company.former ? parse(company.former) : null,
  }));
  const siblings = new Map();
  for (const { company, current } of index) {
    if (!siblings.has(current.core)) siblings.set(current.core, []);
    siblings.get(current.core).push(company);
  }
  function lookup(input) {
    const query = input.trim();
    if (query.length > QUERY_LIMIT) return [];
    // A trailing state narrows the name lookup, including multi-word states.
    let text = query.replace(/^cin\s*[:#-]?\s*(?=[a-z]*\d)/i, '');
    const lower = text.toLowerCase().replace(/\s+/g, ' ');
    const region = states.find(([label]) => lower === label || lower.endsWith(' ' + label));
    if (region) text = lower.slice(0, -region[0].length).replace(/[ ,]+$/, '');
    const q = parseName(text);
    if (text && !q.raw) return [];
    const number = /\d/.test(q.raw) ? q.raw.replaceAll(' ', '').toUpperCase() : '';
    const scores = new Map();
    const score = (name) => {
      if (!scores.has(name)) scores.set(name, scoreName(q, name));
      return scores.get(name);
    };
    const hits = [];
    for (const { company, current, former } of index) {
      if (region && company.state !== region[1]) continue;
      if (!text) {
        hits.push({ company, rank: 0, field: 'browse', close: false });
        continue;
      }
      if (number) {
        const rank = scoreCin(number, company.cin);
        if (rank < Infinity) hits.push({ company, rank, field: 'cin', close: rank >= 30 });
        continue;
      }
      const now = score(current);
      const before = former ? score(former) : Infinity;
      const rank = Math.min(now, before);
      if (rank === Infinity) continue;
      const old = before < now;
      hits.push({
        company,
        rank: rank + (old ? 0.5 : 0),
        field: old ? 'former' : 'current',
        close: rank >= 30,
      });
    }
    return hits;
  }
  return {
    lookup,
    similar(company) {
      return siblings.get(parse(company.name).core).filter((c) => c.cin !== company.cin);
    },
  };
}

export function selectResults(hits, { state = '', status = '', sort = 'best' } = {}) {
  const filtered = hits.filter(
    ({ company: c }) => (!state || c.state === state) && (!status || c.status === status),
  );
  return filtered.sort((a, b) => {
    const x = a.company,
      y = b.company;
    let delta = 0;
    if (sort === 'best') delta = a.rank - b.rank;
    if (sort === 'name') delta = x.name.localeCompare(y.name);
    if (sort === 'oldest') delta = x.date.localeCompare(y.date);
    if (sort === 'capital') delta = y.capital - x.capital;
    return delta || y.date.localeCompare(x.date) || x.cin.localeCompare(y.cin);
  });
}
