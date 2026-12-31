// The supplied CSV has seven columns. Keep quoted cells intact if a later
// export contains commas or escaped quotes. Reject partial records.
function parseRows(text) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  const data = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (c === '"') {
      if (quoted && data[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(cell.trim());
      cell = '';
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (quoted) throw new Error('Unclosed CSV field');
  return rows;
}

export function readDirectory(csv) {
  const [header, ...rows] = parseRows(csv);
  if (
    header?.join(',') !== 'company_number,name,old_name,state,incorporated,status,paid_up_capital_inr' ||
    !rows.length
  )
    throw new Error('Invalid directory header or empty file');
  const seen = new Set();
  return rows.map((cells, i) => {
    const [cin, name, former, state, date, status, capital] = cells;
    if (
      cells.length !== 7 ||
      !name ||
      !state ||
      !status ||
      !/^[A-Z0-9]{21}$/.test(cin) ||
      seen.has(cin) ||
      !/^\d+$/.test(capital) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date
    ) {
      throw new Error('Invalid or duplicate company at record ' + (i + 1));
    }
    seen.add(cin);
    return { cin, name, former, state, date, status, capital: Number(capital) };
  });
}
