import { AUDIT_PER_PAGE, type AuditFilters } from './adapters';
import { AUDIT_ACTIONS } from './audit-actions';

/** The URL params the audit tab owns; `tab` and anything else in the URL are left alone. */
export const AUDIT_PARAMS = ['actor', 'action', 'from', 'to', 'page'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Keeps absurd `page` values out of the request; anything this far out lands on the past-end state. */
const MAX_PAGE = 100000;
const KNOWN = new Set(AUDIT_ACTIONS.map((a) => a.action));

/** Dates before this are a year still being typed (0002, 0020, 0202…), not a filter. */
const MIN_YEAR = 2000;

/** A real calendar date in `YYYY-MM-DD` from MIN_YEAR on (2026-02-30 and 0002-12-03 are not). */
export function isIsoDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < MIN_YEAR) return false;
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** Reads the URL; values the API would reject (not a uuid, unknown action, bad date or page) are dropped. */
export function auditFiltersFromSearch(sp: URLSearchParams): AuditFilters {
  const actor = sp.get('actor') ?? '';
  const action = sp.get('action') ?? '';
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  const page = Number(sp.get('page') ?? '1');
  return {
    actor: UUID.test(actor) ? actor : null,
    action: KNOWN.has(action) ? action : null,
    from: isIsoDate(from) ? from : null,
    to: isIsoDate(to) ? to : null,
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

/** `Từ ngày` after `Đến ngày`; such a range is never sent. */
export function isReversedRange(f: AuditFilters): boolean {
  return f.from !== null && f.to !== null && f.from > f.to;
}

export function auditLastPage(total: number): number {
  return Math.max(1, Math.ceil(total / AUDIT_PER_PAGE));
}

/** "Hiển thị 21–40 trên 45 mục"; "0 mục" when nothing matches; "{total} mục" past the last page. */
export function auditRangeLabel(page: number, total: number): string {
  if (total === 0) return '0 mục';
  const from = (page - 1) * AUDIT_PER_PAGE + 1;
  if (from > total) return `${String(total)} mục`;
  const to = Math.min(page * AUDIT_PER_PAGE, total);
  return `Hiển thị ${String(from)}–${String(to)} trên ${String(total)} mục`;
}
