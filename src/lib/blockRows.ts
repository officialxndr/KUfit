/** Up to four to a row, spread evenly: five exercises make 3 + 2, not 4 + 1. */
export function blockRows<T>(items: T[], perRow = 4): T[][] {
  const count = Math.ceil(items.length / perRow);
  const rows: T[][] = [];
  for (let i = 0, start = 0; i < count; i++) {
    const size = Math.ceil((items.length - start) / (count - i));
    rows.push(items.slice(start, start + size));
    start += size;
  }
  return rows;
}
