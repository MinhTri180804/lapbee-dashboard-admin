import { act, renderHook, waitFor } from '@testing-library/react';
import { http as mock, HttpResponse } from 'msw';
import type { Query, QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createQueryClient } from '@/app/query-client';
import { on } from '@/shared/api/events';
import { postDetail, postId } from '@/test/fixtures/posts';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { createTestQueryClient, createWrapper } from '@/test/render';
import { postKeys, type PostDto } from '../model/adapters';
import { usePost } from './use-post';
import {
  useCreatePost,
  useDeletePost,
  usePublishPost,
  useUnpublishPost,
  useUpdatePost,
} from './use-post-mutations';

const BASE = 'http://localhost/admin/v1';
const P1 = postId(1);

const offs: (() => void)[] = [];
afterEach(() => {
  offs.splice(0).forEach((off) => {
    off();
  });
});

/** Records each request body sent to `path`, answering with `reply`. */
function capture(method: 'post' | 'patch', path: string, reply: PostDto, status = 200) {
  const bodies: unknown[] = [];
  server.use(
    mock[method](`${BASE}${path}`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(reply, { status });
    }),
  );
  return bodies;
}

/** Lists and the total are invalidated, not the detail that was just written. */
function expectListsInvalidated(invalidate: MockInstance<QueryClient['invalidateQueries']>) {
  expect(invalidate).toHaveBeenCalledTimes(1);
  const filters = invalidate.mock.calls[0]?.[0];
  expect(filters?.queryKey).toEqual(postKeys.all);
  const matches = (queryKey: readonly unknown[]) =>
    filters?.predicate?.({ queryKey } as unknown as Query) ?? true;
  expect(matches(postKeys.detail(P1))).toBe(false);
  expect(matches(postKeys.total)).toBe(true);
  expect(matches(postKeys.list({ cat: null, status: null, q: '', page: 1 }))).toBe(true);
}

describe('usePost', () => {
  it('loads GET /posts/:id', async () => {
    const paths: string[] = [];
    server.use(
      mock.get(`${BASE}/posts/:id`, ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json(postDetail(1));
      }),
    );
    const { result } = renderHook(() => usePost(P1), { wrapper: createWrapper() });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(paths).toEqual([`/admin/v1/posts/${P1}`]);
    expect(result.current.data?.title).toBe('Bài viết số 1');
  });

  it('does not fetch without an id', async () => {
    const paths: string[] = [];
    server.use(
      mock.get(`${BASE}/posts/:id`, ({ request }) => {
        paths.push(request.url);
        return HttpResponse.json(postDetail(1));
      }),
    );
    const { result } = renderHook(() => usePost(null), { wrapper: createWrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(paths).toHaveLength(0);
    expect(result.current.fetchStatus).toBe('idle');
  });
});

describe('post mutations', () => {
  it('useCreatePost posts the body and invalidates posts', async () => {
    const bodies = capture('post', '/posts', postDetail(1), 201);
    const qc = createTestQueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    // gcTime 0 drops an unobserved query at once, so the write is checked, not the cache.
    const set = vi.spyOn(qc, 'setQueryData');
    const { result } = renderHook(() => useCreatePost(), { wrapper: createWrapper(qc) });
    const dto = await act(() => result.current.mutateAsync({ title: 'Mới' }));
    expect(bodies).toEqual([{ title: 'Mới' }]);
    expect(dto.id).toBe(P1);
    expectListsInvalidated(invalidate);
    expect(set).toHaveBeenCalledWith(postKeys.detail(P1), postDetail(1));
  });

  it('useUpdatePost sends { version, ...changes } and stores the returned post', async () => {
    const saved = postDetail(1, { title: 'Đổi', version: 4 });
    const bodies = capture('patch', '/posts/:id', saved);
    const qc = createTestQueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    // gcTime 0 drops an unobserved query at once, so the write is checked, not the cache.
    const set = vi.spyOn(qc, 'setQueryData');
    const { result } = renderHook(() => useUpdatePost(), { wrapper: createWrapper(qc) });
    await act(() => result.current.mutateAsync({ id: P1, body: { version: 3, title: 'Đổi' } }));
    expect(bodies).toEqual([{ version: 3, title: 'Đổi' }]);
    expect(set).toHaveBeenCalledWith(postKeys.detail(P1), saved);
    expectListsInvalidated(invalidate);
  });

  it('usePublishPost sends { version } and stores the returned post', async () => {
    const saved = postDetail(1, { status: 'published', version: 5 });
    const bodies = capture('post', '/posts/:id/publish', saved);
    const qc = createTestQueryClient();
    // gcTime 0 drops an unobserved query at once, so the write is checked, not the cache.
    const set = vi.spyOn(qc, 'setQueryData');
    const { result } = renderHook(() => usePublishPost(), { wrapper: createWrapper(qc) });
    await act(() => result.current.mutateAsync({ id: P1, version: 4 }));
    expect(bodies).toEqual([{ version: 4 }]);
    expect(set).toHaveBeenCalledWith(postKeys.detail(P1), saved);
  });

  it('useUnpublishPost sends { version } and stores the returned post', async () => {
    const saved = postDetail(1, { status: 'draft', version: 6 });
    const bodies = capture('post', '/posts/:id/unpublish', saved);
    const qc = createTestQueryClient();
    // gcTime 0 drops an unobserved query at once, so the write is checked, not the cache.
    const set = vi.spyOn(qc, 'setQueryData');
    const { result } = renderHook(() => useUnpublishPost(), { wrapper: createWrapper(qc) });
    await act(() => result.current.mutateAsync({ id: P1, version: 5 }));
    expect(bodies).toEqual([{ version: 5 }]);
    expect(set).toHaveBeenCalledWith(postKeys.detail(P1), saved);
  });

  it('useDeletePost sends ?version= and drops the detail', async () => {
    const urls: URL[] = [];
    server.use(
      mock.delete(`${BASE}/posts/:id`, ({ request }) => {
        urls.push(new URL(request.url));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const qc = createTestQueryClient();
    const remove = vi.spyOn(qc, 'removeQueries');
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    const { result } = renderHook(() => useDeletePost(), { wrapper: createWrapper(qc) });
    await act(() => result.current.mutateAsync({ id: P1, version: 2 }));
    expect(urls.map((u) => [u.pathname, u.search])).toEqual([
      [`/admin/v1/posts/${P1}`, '?version=2'],
    ]);
    expect(remove).toHaveBeenCalledWith({ queryKey: postKeys.detail(P1) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: postKeys.all });
  });

  it('emits conflict on VERSION_CONFLICT, no toast', async () => {
    server.use(mock.patch(`${BASE}/posts/:id`, () => problem(409, 'VERSION_CONFLICT')));
    const conflict = vi.fn();
    const toast = vi.fn();
    offs.push(on('conflict', conflict), on('toast', toast));
    const { result } = renderHook(() => useUpdatePost(), {
      wrapper: createWrapper(createQueryClient()),
    });
    await act(() =>
      result.current
        .mutateAsync({ id: P1, body: { version: 1, title: 'x' } })
        .catch(() => undefined),
    );
    expect(conflict).toHaveBeenCalledWith({ invalidates: [postKeys.all] });
    expect(toast).not.toHaveBeenCalled();
  });

  it('leaves POST_INVALID to the caller (no toast)', async () => {
    server.use(
      mock.post(`${BASE}/posts/:id/publish`, () =>
        problem(422, 'POST_INVALID', { errors: [{ path: 'title', message: 'Trống.' }] }),
      ),
    );
    const toast = vi.fn();
    offs.push(on('toast', toast));
    const { result } = renderHook(() => usePublishPost(), {
      wrapper: createWrapper(createQueryClient()),
    });
    await act(() => result.current.mutateAsync({ id: P1, version: 1 }).catch(() => undefined));
    expect(toast).not.toHaveBeenCalled();
  });
});
