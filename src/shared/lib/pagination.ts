/** The last page for `total` items, `perPage` a page; at least 1. */
export function lastPage(total: number, perPage: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/**
 * "Hiển thị 21–40 trên 45 {noun}"; "0 {noun}" when nothing matches; "{total} {noun}" past the
 * last page.
 */
export function rangeLabel(page: number, total: number, perPage: number, noun: string): string {
  if (total === 0) return `0 ${noun}`;
  const from = (page - 1) * perPage + 1;
  if (from > total) return `${String(total)} ${noun}`;
  const to = Math.min(page * perPage, total);
  return `Hiển thị ${String(from)}–${String(to)} trên ${String(total)} ${noun}`;
}
