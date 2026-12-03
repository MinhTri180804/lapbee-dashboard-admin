import type { ApiToken, AuditQuery } from '../api/repo';

export type {
  ApiToken,
  AuditItem,
  AuditPage,
  FailureItem,
  FailurePage,
  NewToken,
} from '../api/repo';

export const systemKeys = {
  all: ['system'] as const,
  tokens: ['system', 'tokens'] as const,
  audit: (p: AuditQuery) => ['system', 'audit', p] as const,
  failures: (page: number) => ['system', 'failures', page] as const,
};

export const AUDIT_PER_PAGE = 20;
export const FAILURES_PER_PAGE = 20;

export type AuditFilters = {
  actor: string | null;
  action: string | null;
  /** YYYY-MM-DD */
  from: string | null;
  to: string | null;
  page: number;
};

/** Plain string concatenation (no Date) so the result never depends on the browser time zone. */
export function toAuditQuery(f: AuditFilters): AuditQuery {
  return {
    ...(f.actor ? { actor: f.actor } : {}),
    ...(f.action ? { action: f.action } : {}),
    ...(f.from ? { from: `${f.from}T00:00:00+07:00` } : {}),
    ...(f.to ? { to: `${f.to}T23:59:59.999+07:00` } : {}),
    page: f.page,
    perPage: AUDIT_PER_PAGE,
  };
}

export const MAX_ACTIVE_TOKENS = 2;

export function activeTokenCount(list: readonly ApiToken[]): number {
  return list.filter((t) => t.revokedAt === null).length;
}
