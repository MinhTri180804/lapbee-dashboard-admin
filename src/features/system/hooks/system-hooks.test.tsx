import { act, renderHook, waitFor } from '@testing-library/react';
import { http as mock, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/query-client';
import { on } from '@/shared/api/events';
import { auditPageFixture, failurePageFixture, tokenFixtures } from '@/test/fixtures/system';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { createWrapper } from '@/test/render';
import { systemKeys } from '../model/adapters';
import { useAuditLogs } from './use-audit-logs';
import { useDeliveryFailures } from './use-delivery-failures';
import { useCreateToken, useRevokeToken, useTokens } from './use-tokens';

const BASE = 'http://localhost/admin/v1';
const SECRET = 'lbp_secret_token_value_123';

const offs: (() => void)[] = [];
afterEach(() => {
  offs.splice(0).forEach((off) => {
    off();
  });
});

describe('token hooks', () => {
  it('useTokens lists tokens', async () => {
    server.use(mock.get(`${BASE}/api-tokens`, () => HttpResponse.json(tokenFixtures)));
    const { result } = renderHook(() => useTokens(), { wrapper: createWrapper() });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data).toHaveLength(3);
  });

  it('useCreateToken posts { name }, returns the token and never caches it in queries or mutations', async () => {
    const bodies: unknown[] = [];
    let listCalls = 0;
    server.use(
      mock.get(`${BASE}/api-tokens`, () => {
        listCalls += 1;
        return HttpResponse.json(tokenFixtures);
      }),
      mock.post(`${BASE}/api-tokens`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ id: 'new-id', token: SECRET }, { status: 201 });
      }),
    );
    const qc = createQueryClient();
    const { result, unmount } = renderHook(
      () => ({ list: useTokens(), create: useCreateToken() }),
      { wrapper: createWrapper(qc) },
    );
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
    });
    let created: { id: string; token: string } | undefined;
    await act(async () => {
      created = await result.current.create.mutateAsync('Landing mới');
    });
    expect(bodies).toEqual([{ name: 'Landing mới' }]);
    expect(created?.token).toBe(SECRET);
    await waitFor(() => {
      expect(listCalls).toBe(2);
    });
    unmount();
    await waitFor(() => {
      expect(
        qc
          .getMutationCache()
          .getAll()
          .some((m) => JSON.stringify(m.state.data ?? null).includes(SECRET)),
      ).toBe(false);
    });
    for (const query of qc.getQueryCache().getAll()) {
      expect(JSON.stringify(query.state.data ?? null)).not.toContain(SECRET);
    }
    expect(
      JSON.stringify(
        qc
          .getMutationCache()
          .getAll()
          .map((m) => m.state.variables),
      ),
    ).not.toContain(SECRET);
  });

  it('useCreateToken handles API_TOKEN_LIMIT itself (no default toast)', async () => {
    server.use(mock.post(`${BASE}/api-tokens`, () => problem(409, 'API_TOKEN_LIMIT')));
    const toast = vi.fn();
    offs.push(on('toast', toast));
    const { result } = renderHook(() => useCreateToken(), {
      wrapper: createWrapper(createQueryClient()),
    });
    await act(() => result.current.mutateAsync('x').catch(() => undefined));
    expect(toast).not.toHaveBeenCalled();
  });

  it('positive control: a mutation without handlesErrors does toast on the same failure', async () => {
    server.use(mock.delete(`${BASE}/api-tokens/:id`, () => problem(409, 'API_TOKEN_LIMIT')));
    const toast = vi.fn();
    offs.push(on('toast', toast));
    const { result } = renderHook(() => useRevokeToken(), {
      wrapper: createWrapper(createQueryClient()),
    });
    await act(() => result.current.mutateAsync('t').catch(() => undefined));
    expect(toast).toHaveBeenCalled();
  });

  it('useRevokeToken sends DELETE /api-tokens/:id and reloads the list', async () => {
    const deletes: string[] = [];
    let listCalls = 0;
    server.use(
      mock.get(`${BASE}/api-tokens`, () => {
        listCalls += 1;
        return HttpResponse.json(tokenFixtures);
      }),
      mock.delete(`${BASE}/api-tokens/:id`, ({ params }) => {
        deletes.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { result } = renderHook(() => ({ list: useTokens(), revoke: useRevokeToken() }), {
      wrapper: createWrapper(),
    });
    await waitFor(() => {
      expect(result.current.list.isSuccess).toBe(true);
    });
    await act(() => result.current.revoke.mutateAsync('tok-1'));
    expect(deletes).toEqual(['tok-1']);
    await waitFor(() => {
      expect(listCalls).toBe(2);
    });
  });
});

describe('useAuditLogs', () => {
  it('sends the filters as query params', async () => {
    const urls: URL[] = [];
    server.use(
      mock.get(`${BASE}/audit-logs`, ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json(auditPageFixture);
      }),
    );
    const filters = {
      actor: '30000000-0000-4000-a000-000000000001',
      action: 'post.published',
      from: '2026-12-01',
      to: '2026-12-03',
      page: 2,
    };
    const { result } = renderHook(() => useAuditLogs(filters), { wrapper: createWrapper() });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    const p = urls[0]?.searchParams;
    expect(p?.get('actor')).toBe(filters.actor);
    expect(p?.get('action')).toBe('post.published');
    expect(p?.get('from')).toBe('2026-12-01T00:00:00+07:00');
    expect(p?.get('to')).toBe('2026-12-03T23:59:59.999+07:00');
    expect(p?.get('page')).toBe('2');
    expect(p?.get('perPage')).toBe('20');
  });

  it('does not fetch when disabled', async () => {
    let calls = 0;
    server.use(
      mock.get(`${BASE}/audit-logs`, () => {
        calls += 1;
        return HttpResponse.json(auditPageFixture);
      }),
    );
    renderHook(
      () => useAuditLogs({ actor: null, action: null, from: null, to: null, page: 1 }, false),
      { wrapper: createWrapper() },
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(0);
  });
});

describe('useDeliveryFailures', () => {
  it('requests page and perPage 20 and keys by page', async () => {
    const urls: URL[] = [];
    server.use(
      mock.get(`${BASE}/delivery/failures`, ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json(failurePageFixture);
      }),
    );
    const { result } = renderHook(() => useDeliveryFailures(3), { wrapper: createWrapper() });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(urls[0]?.searchParams.get('page')).toBe('3');
    expect(urls[0]?.searchParams.get('perPage')).toBe('20');
    expect(systemKeys.failures(3)).toEqual(['system', 'failures', 3]);
  });
});
