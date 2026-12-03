import { describe, expect, it } from 'vitest';
import { tokenFixtures } from '@/test/fixtures/system';
import { activeTokenCount, toAuditQuery } from './adapters';
import { AUDIT_ACTIONS, auditActionLabel } from './audit-actions';

const base = { actor: null, action: null, from: null, to: null, page: 1 };

describe('toAuditQuery', () => {
  it('turns dates into +07:00 day bounds by string concatenation', () => {
    const q = toAuditQuery({ ...base, from: '2026-12-03', to: '2026-12-03' });
    expect(q.from).toBe('2026-12-03T00:00:00+07:00');
    expect(q.to).toBe('2026-12-03T23:59:59.999+07:00');
    expect(q.perPage).toBe(20);
  });

  it('omits empty params and keeps the page', () => {
    expect(toAuditQuery({ ...base, page: 3 })).toEqual({ page: 3, perPage: 20 });
    expect(toAuditQuery({ ...base, actor: 'u1', action: 'post.created' })).toEqual({
      actor: 'u1',
      action: 'post.created',
      page: 1,
      perPage: 20,
    });
  });
});

describe('audit actions', () => {
  it('labels known actions and echoes unknown ones', () => {
    expect(auditActionLabel('post.published')).toBe('Xuất bản bài viết');
    expect(auditActionLabel('x.y')).toBe('x.y');
  });

  it('lists 43 unique actions', () => {
    expect(AUDIT_ACTIONS).toHaveLength(43);
    expect(new Set(AUDIT_ACTIONS.map((a) => a.action)).size).toBe(43);
    expect(AUDIT_ACTIONS.every((a) => a.label.length > 0)).toBe(true);
  });
});

describe('activeTokenCount', () => {
  it('ignores revoked tokens', () => {
    expect(activeTokenCount(tokenFixtures)).toBe(2);
    expect(activeTokenCount([])).toBe(0);
  });
});
