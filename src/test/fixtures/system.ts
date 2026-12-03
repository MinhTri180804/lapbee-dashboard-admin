import type { ApiToken, AuditItem, AuditPage, FailureItem, FailurePage } from '@/features/system';

export const tokenFixtures = [
  {
    id: '10000000-0000-4000-a000-000000000001',
    name: 'Landing production',
    createdAt: '2026-11-01T03:00:00.000Z',
    lastUsedAt: '2026-12-02T08:30:00.000Z',
    revokedAt: null,
  },
  {
    id: '10000000-0000-4000-a000-000000000002',
    name: 'Landing staging',
    createdAt: '2026-11-10T03:00:00.000Z',
    lastUsedAt: null,
    revokedAt: null,
  },
  {
    id: '10000000-0000-4000-a000-000000000003',
    name: 'Token cũ',
    createdAt: '2026-10-01T03:00:00.000Z',
    lastUsedAt: '2026-10-20T03:00:00.000Z',
    revokedAt: '2026-10-25T03:00:00.000Z',
  },
] satisfies ApiToken[];

export function auditItem(n: number, overrides: Partial<AuditItem> = {}): AuditItem {
  return {
    id: `20000000-0000-4000-a000-${String(n).padStart(12, '0')}`,
    actorId: '30000000-0000-4000-a000-000000000001',
    action: 'post.published',
    targetType: 'post',
    targetId: '40000000-0000-4000-a000-000000000001',
    ip: '203.0.113.7',
    userAgent: 'Mozilla/5.0 (Macintosh)',
    data: { slug: 'bai-viet', before: { status: 'draft' } },
    createdAt: '2026-12-03T02:15:00.000Z',
    ...overrides,
  } satisfies AuditItem;
}

export const auditPageFixture = {
  items: [auditItem(1), auditItem(2, { actorId: null, action: 'x.unknown', data: null })],
  total: 2,
  page: 1,
  perPage: 20,
} satisfies AuditPage;

export function failureItem(n: number, overrides: Partial<FailureItem> = {}): FailureItem {
  return {
    id: `50000000-0000-4000-a000-${String(n).padStart(12, '0')}`,
    tags: ['site', 'posts'],
    status: 'failed',
    attempts: 5,
    lastStatusCode: 502,
    lastError: 'Bad gateway',
    createdAt: '2026-12-03T01:00:00.000Z',
    finishedAt: '2026-12-03T01:10:00.000Z',
    ...overrides,
  } satisfies FailureItem;
}

export const failurePageFixture = {
  items: [failureItem(1), failureItem(2, { lastStatusCode: null, finishedAt: null })],
  total: 2,
  page: 1,
  perPage: 20,
} satisfies FailurePage;
