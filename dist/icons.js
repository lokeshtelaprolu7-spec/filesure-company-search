// Small inline vector icons share the same stroke, sizes and colour.
const paths = {
  search: '<circle cx="10.4" cy="10.4" r="7.2"/><path d="m16 16 5 5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  status:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9a2.6 2.6 0 1 1 4.5 1.8c-1.1 1.1-2 1.1-2 3M12 17h.01"/>',
  bookmark:
    '<path d="M5.3 5.2a2.1 2.1 0 0 1 2.1-2.1h9.2a2.1 2.1 0 0 1 2.1 2.1v15.9L12 16.8l-6.7 4.3Z"/>',
  copy: '<rect x="8.6" y="8.6" width="12.5" height="12.5" rx="2.3"/><path d="M15.5 5.4v-.3A2.1 2.1 0 0 0 13.4 3H5.1A2.1 2.1 0 0 0 3 5.1v8.3a2.1 2.1 0 0 0 2.1 2.1h.3"/>',
  sort: '<path d="M6 4v16m-3.2-3.5L6 20l3.2-3.5M11 5h10m-10 5h7m-7 5h4"/>',
  list: '<path d="M8.5 5.5H21M8.5 12H21M8.5 18.5H21"/><path stroke-width="3" d="M3.5 5.5h.01M3.5 12h.01M3.5 18.5h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/>',
  check: '<path d="m5 12 4.5 5L20 6"/>',
  none: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5m-13-8 5-5m-5 0 5 5"/>',
};

export function icon(key) {
  return (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths[key] +
    '</svg>'
  );
}
