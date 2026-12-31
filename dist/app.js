import { readDirectory } from './directory.js';
import { makeIndex, selectResults, QUERY_LIMIT } from './search.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const query = $('query'),
  state = $('state'),
  status = $('status'),
  sort = $('sort');
const panel = $('panel');
const PER_PAGE = 12;
const KEY = 'filesure:company-finder:saved-v1';
const params = new URLSearchParams(location.search);
const formatDay = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const money = new Intl.NumberFormat('en-IN');
const colors = ['lilac', 'ocean', 'gold', 'pink', 'peach', 'indigo', 'mint'];
const tones = {
  Active: 'green',
  'Strike Off': 'red',
  'Under Liquidation': 'orange',
  Amalgamated: 'blue',
};
let index,
  companies,
  hits = [],
  lastQuery = null,
  page = 1,
  view = 'list',
  savedOnly = false;
let saved = new Set(),
  toastTimer,
  typing,
  ready = false;

function escape(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
function date(c) {
  return formatDay.format(new Date(c.date));
}
function amount(c) {
  return '₹' + money.format(c.capital);
}
function monogram(c) {
  const words = c.name.split(' ');
  const color = colors[(words[0].charCodeAt(0) + 2 * words[0].length) % colors.length];
  return `<span class="monogram ${color}" aria-hidden="true">${escape(words[0][0] + words[1][0])}</span>`;
}
function badge(c) {
  return `<span class="badge ${tones[c.status] || ''}">${escape(c.status)}</span>`;
}
function cinLine(c) {
  return `<span class="cin"><code>${c.cin}</code><button data-copy="${c.cin}" title="Copy CIN" aria-label="Copy CIN ${c.cin}">${icon('copy')}</button></span>`;
}
function bookmark(c) {
  const active = saved.has(c.cin);
  const action = active ? 'Remove from saved' : 'Save company';
  return `<button data-bookmark="${c.cin}" class="save" title="${action}" aria-pressed="${active}" aria-label="${action} · ${escape(c.name)} · ${c.cin}">${icon('bookmark')}</button>`;
}
function record(hit) {
  const { company: c, field, close } = hit;
  const reason = close
    ? field === 'cin'
      ? 'Similar CIN'
      : field === 'former'
        ? 'Similar former name'
        : 'Close spelling'
    : '';
  return `<tr data-company="${c.cin}">
    <td><div class="identity">${monogram(c)}<div class="name">
      <button class="company" data-open="${c.cin}">${escape(c.name)}</button>
      ${cinLine(c)}
      ${c.former ? `<span class="former ${field === 'former' ? 'matched' : ''}">Formerly ${escape(c.former)}</span>` : ''}
      ${reason ? `<span class="reason">${reason}</span>` : ''}
    </div></div></td>
    <td data-label="State">${escape(c.state)}</td>
    <td data-label="Status">${badge(c)}</td>
    <td data-label="Incorporated">${date(c)}</td>
    <td data-label="Paid-up capital">${amount(c)}</td>
    <td>${bookmark(c)}</td>
  </tr>`;
}

function notice(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 2200);
}

function loadSaved() {
  try {
    const entries = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (Array.isArray(entries)) saved = new Set(entries.filter((cin) => companies.has(cin)));
  } catch {
    /* In privacy mode bookmarks still work in the current tab. */
  }
}
function toggleSave(cin) {
  const remove = saved.has(cin);
  if (remove) saved.delete(cin);
  else saved.add(cin);
  let message = remove ? 'Removed from saved companies' : 'Company saved on this device';
  try {
    localStorage.setItem(KEY, JSON.stringify([...saved]));
  } catch {
    message = remove ? 'Company removed' : 'Saved for this session only';
  }
  notice(message);
  render();
  document.querySelector(`[data-bookmark="${cin}"]`)?.focus({ preventScroll: true });
}

function empty(title, description, action, label) {
  return `<div class="empty"><div class="empty-icon">${icon(action === 'browse' ? 'bookmark' : 'none')}</div>
    <h3>${escape(title)}</h3><p>${escape(description)}</p>
    <button class="primary" data-action="${action}">${escape(label)}</button></div>`;
}

function pageButtons(count) {
  const last = Math.ceil(count / PER_PAGE);
  if (last <= 1) return '';
  const pages = new Set([1, last, page - 1, page, page + 1]);
  if (page <= 2) pages.add(3);
  if (page >= last - 1) pages.add(last - 2);
  let output = '',
    prev = 0;
  for (const p of [...pages].filter((n) => n > 0 && n <= last).sort((a, b) => a - b)) {
    if (p - prev > 1) output += '<span aria-hidden="true">…</span>';
    output += `<button data-page="${p}" aria-label="Page ${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`;
    prev = p;
  }
  const from = (page - 1) * PER_PAGE;
  return `<span>Showing ${from + 1}–${Math.min(from + PER_PAGE, count)} of ${count}</span>
    <div class="pages"><button data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>Previous</button>
    <span class="numbers">${output}</span><span class="position">Page ${page} of ${last}</span>
    <button data-page="${page + 1}" ${page === last ? 'disabled' : ''}>Next</button></div>`;
}

function syncUrl(q) {
  const next = new URLSearchParams();
  if (q && q.length <= QUERY_LIMIT) next.set('q', q);
  if (state.value) next.set('state', state.value);
  if (status.value) next.set('status', status.value);
  if (sort.value !== (q ? 'best' : 'newest')) next.set('sort', sort.value);
  if (page > 1) next.set('page', page);
  if (view === 'grid') next.set('view', 'grid');
  if (savedOnly) next.set('saved', '1');
  const path = location.pathname + (next.size ? '?' + next.toString() : '');
  if (location.pathname + location.search !== path) history.replaceState(null, '', path);
}

function render() {
  if (!ready) return;
  const q = query.value.trim();
  const filtered = !!(state.value || status.value);
  if (q !== lastQuery) {
    hits = index.lookup(q);
    lastQuery = q;
  }
  const scope = savedOnly ? hits.filter((h) => saved.has(h.company.cin)) : hits;
  const results = selectResults(scope, { state: state.value, status: status.value, sort: sort.value });
  const count = results.length;
  page = Math.max(1, Math.min(page, Math.ceil(count / PER_PAGE)));
  syncUrl(q);
  $('saved').setAttribute('aria-pressed', savedOnly);
  $('saved-count').hidden = !saved.size;
  $('saved-count').textContent = saved.size;
  $('clear').hidden = !query.value;
  document.querySelector('kbd').hidden = !!query.value;
  $('section-title').textContent = savedOnly
    ? 'Saved companies'
    : q
      ? 'Search results'
      : filtered
        ? 'Filtered companies'
        : 'All companies';
  $('total').textContent = count;
  $('total').setAttribute('aria-label', count + (count === 1 ? ' company' : ' companies'));
  $('reset').hidden = !q && !filtered && !savedOnly;
  $('reset').textContent = savedOnly && !filtered && !q ? 'View all' : 'Clear all';
  sort.options[0].hidden = !q;
  status.classList.toggle('extended', status.value === 'Under Liquidation');
  state.classList.toggle('extended', state.value === 'Uttar Pradesh');
  for (const btn of document.querySelectorAll('[data-view]'))
    btn.setAttribute('aria-pressed', btn.dataset.view === view);
  const note = $('note');
  note.hidden = true;
  let content;
  if (q.length > QUERY_LIMIT) {
    content = empty(
      'Search is too long',
      'Use up to ' + QUERY_LIMIT + ' characters. Try just the company name or a single CIN.',
      'clear',
      'Clear search',
    );
  } else if (savedOnly && !saved.size) {
    content = empty(
      'No saved companies yet',
      'Use the bookmark beside a company to save it on this device.',
      'browse',
      'Browse all companies',
    );
  } else if (!count && filtered && scope.length) {
    content = empty(
      'No companies match these filters',
      `${scope.length} ${scope.length === 1 ? 'company matches' : 'companies match'} without the state and status filters. Clear them to keep your search.`,
      'unfilter',
      'Clear filters',
    );
  } else if (!count && savedOnly) {
    content = empty(
      'No match in saved companies',
      'Try this search across the whole directory.',
      'unsaveScope',
      'Search all companies',
    );
  } else if (!count) {
    content = empty(
      'No companies found',
      'Check the spelling, try a shorter name or enter the last six digits of the CIN.',
      'clear',
      'Clear search',
    );
  } else {
    if (results.every((r) => r.close)) {
      note.textContent =
        results[0].field === 'cin'
          ? 'No exact CIN found. Check the similar numbers below before choosing a company.'
          : 'Showing close spellings. Check the company number and state to confirm a match.';
      note.hidden = false;
    }
    const start = (page - 1) * PER_PAGE;
    content = `<table aria-label="Companies" class="${view}"><thead><tr>
      <th>Company name</th><th>State</th><th>Status</th><th>Incorporated</th><th>Paid-up capital</th><th aria-label="Save"></th>
      </tr></thead><tbody>${results
        .slice(start, start + PER_PAGE)
        .map(record)
        .join('')}</tbody></table>`;
  }
  $('results').innerHTML = content;
  $('paging').innerHTML = pageButtons(count);
}
function refresh() {
  page = 1;
  render();
}
function searchNow() {
  clearTimeout(typing);
  sort.value = query.value.trim() ? 'best' : 'newest';
  refresh();
}
function reset() {
  state.value = status.value = query.value = '';
  savedOnly = false;
  searchNow();
}

function openPanel(title, body) {
  panel.innerHTML = `<div class="panel-top"><h2 id="panel-title">${escape(title)}</h2><button data-action="close" aria-label="Close">${icon('x')}</button></div>${body}`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  panel.querySelector('button').focus({ preventScroll: true });
}
function details(cin) {
  const c = companies.get(cin);
  const others = index.similar(c);
  const related = others.length
    ? `<div class="related"><h3>Similar companies (${others.length})</h3>
    ${others.map((r) => `<button data-open="${r.cin}"><strong>${escape(r.name)}</strong><span>${escape(r.state)} · ${date(r)} · ${escape(r.status)}</span><code>${r.cin}</code></button>`).join('')}</div>`
    : '';
  openPanel(
    'Company details',
    `<div class="panel-body">
    <div class="identity">${monogram(c)}<div><h3>${escape(c.name)}</h3>${badge(c)}</div></div>
    <dl><dt>Company number (CIN)</dt><dd>${cinLine(c)}</dd>
    <dt>Former name</dt><dd>${escape(c.former || 'None listed')}</dd>
    <dt>State</dt><dd>${escape(c.state)}</dd><dt>Incorporated</dt><dd>${date(c)}</dd>
    <dt>Paid-up capital</dt><dd>${amount(c)}</dd></dl>${related}
  </div>`,
  );
}
function showTips() {
  const examples = [
    ['Spelling mistakes', 'Try a misspelling or leave out “Private Limited”.', 'Manhtan Logistcs'],
    [
      'Former names',
      'A former name brings up the current company and highlights its old name.',
      'Everline Foods Pvt Ltd',
    ],
    ['Company number (CIN)', 'Paste the full 21-character number or the last six digits.', '100411'],
    [
      'Similar companies',
      'Compare the CIN, state and incorporation date. Select a name to see related companies.',
      'Aarohan Infra (India) Private Limited',
    ],
  ];
  openPanel(
    'Search tips',
    `<div class="panel-body tips">${examples.map(([name, description, sample]) => `<section><h3>${name}</h3><p>${description}</p><button data-example="${sample}">${icon('search')}${sample}</button></section>`).join('')}
    <p>This directory contains 600 fictional companies. Selecting an example clears your filters.</p></div>`,
  );
}
async function copyCin(button) {
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    button.innerHTML = icon('check');
    setTimeout(() => {
      button.innerHTML = icon('copy');
    }, 1300);
    if (!panel.open) notice('CIN copied');
  } catch {
    const range = document.createRange();
    range.selectNodeContents(button.previousElementSibling);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    if (!panel.open) notice('CIN selected. Use your device’s copy command.');
  }
}

function bind() {
  query.addEventListener('input', () => {
    $('clear').hidden = !query.value;
    document.querySelector('kbd').hidden = !!query.value;
    clearTimeout(typing);
    typing = setTimeout(searchNow, 100);
  });
  $('search').addEventListener('submit', (event) => {
    event.preventDefault();
    searchNow();
    query.blur();
  });
  $('clear').onclick = () => {
    query.value = '';
    searchNow();
    query.focus();
  };
  for (const input of [state, status, sort]) input.onchange = refresh;
  $('reset').onclick = reset;
  $('saved').onclick = () => {
    const next = !savedOnly;
    state.value = status.value = query.value = '';
    savedOnly = next;
    searchNow();
  };
  $('tips').onclick = showTips;
  window.addEventListener('keydown', (event) => {
    if (panel.open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
    if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      query.focus();
      query.select();
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      loadSaved();
      render();
    }
  });
  panel.addEventListener('click', (e) => {
    if (e.target === panel) {
      const rect = panel.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      )
        panel.close();
    }
  });
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) {
      const tr = event.target.closest('[data-company]');
      if (tr && !window.getSelection().toString()) details(tr.dataset.company);
      return;
    }
    const d = btn.dataset;
    if (d.copy) copyCin(btn);
    if (d.open) details(d.open);
    if (d.bookmark) toggleSave(d.bookmark);
    if (d.view) {
      view = d.view;
      render();
    }
    if (d.page) {
      page = Number(d.page);
      render();
      $('section-title').focus({ preventScroll: true });
      $('directory').scrollIntoView({ block: 'start' });
    }
    if (d.example) {
      panel.close();
      savedOnly = false;
      state.value = status.value = '';
      query.value = d.example;
      searchNow();
    }
    switch (d.action) {
      case 'browse':
        reset();
        break;
      case 'unsaveScope':
        savedOnly = false;
        refresh();
        break;
      case 'close':
        panel.close();
        break;
      case 'clear':
        $('clear').click();
        break;
      case 'unfilter':
        state.value = status.value = '';
        refresh();
        break;
      case 'retry':
        location.reload();
        break;
    }
  });
}

async function start() {
  for (const i of document.querySelectorAll('[data-icon]')) i.innerHTML = icon(i.dataset.icon);
  bind();
  try {
    const response = await fetch('./companies.csv');
    if (!response.ok) throw new Error('Could not load the directory');
    const rows = readDirectory(await response.text());
    if (rows.length !== 600) throw new Error('Unexpected sample size');
    companies = new Map(rows.map((r) => [r.cin, r]));
    index = makeIndex(rows);
    loadSaved();
    for (const select of [state, status]) {
      const values = [...new Set(rows.map((c) => c[select.id]))].sort();
      for (const value of values) select.add(new Option(value, value));
      if (values.includes(params.get(select.id))) select.value = params.get(select.id);
    }
    query.value = query.value || params.get('q') || '';
    sort.value = query.value.trim() ? 'best' : 'newest';
    if (
      [...sort.options].some((o) => o.value === params.get('sort')) &&
      (query.value.trim() || params.get('sort') !== 'best')
    )
      sort.value = params.get('sort');
    page = Number.isSafeInteger(Number(params.get('page'))) ? Number(params.get('page')) : 1;
    savedOnly = params.get('saved') === '1';
    view = params.get('view') === 'grid' ? 'grid' : 'list';
    ready = true;
    render();
  } catch (error) {
    console.error(error);
    $('total').textContent = '–';
    $('results').innerHTML = empty(
      'Unable to load companies',
      'Check your connection and try loading the directory again.',
      'retry',
      'Try again',
    );
  }
}
start();
