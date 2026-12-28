/**
 * Lays cards of these widths out in rows, always in the same order and never wider than `room`. Rows are filled from
 * the first one, so a new tree only ever joins the end. Returns the indices of every row.
 */
export function rowsOf(widths: number[], room: number, gap: number): number[][] {
  const rows: number[][] = [];
  let used = Infinity;
  widths.forEach((width, index) => {
    // A little slack, because these are sums of fractions.
    if (used + gap + width > room + 1e-6) {
      rows.push([]);
      used = -gap;
    }
    rows[rows.length - 1].push(index);
    used += gap + width;
  });
  return rows;
}
