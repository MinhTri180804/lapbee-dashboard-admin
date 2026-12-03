import { renderHook, waitFor } from '@testing-library/react';
import { http as mock, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { sessionStore } from '@/shared/auth/session-store';
import { meFixture } from '@/test/fixtures/auth';
import { server } from '@/test/msw/server';
import { createTestQueryClient, createWrapper } from '@/test/render';
import { useUserNames, useUserOptions } from './use-user-names';

const BASE = 'http://localhost/admin/v1';

const user = (id: string, name: string) => ({
  id,
  email: `${id}@lapbee.test`,
  name,
  status: 'active' as const,
  roleIds: [],
  version: 1,
});

function mockUsers() {
  const calls = { n: 0 };
  server.use(
    mock.get(`${BASE}/users`, () => {
      calls.n += 1;
      return HttpResponse.json({
        items: [user('u-2', 'Trần Bình'), user('u-1', 'Ân Nguyễn'), user('u-3', 'Lê Minh')],
        total: 3,
        page: 1,
        perPage: 100,
      });
    }),
  );
  return calls;
}

describe('useUserOptions', () => {
  beforeEach(() => {
    sessionStore.signIn({ ...meFixture, permissions: ['user.read'] });
  });

  it('returns users sorted by name (vi)', async () => {
    mockUsers();
    const { result } = renderHook(() => useUserOptions(), { wrapper: createWrapper() });
    await waitFor(() => {
      expect(result.current).not.toBeNull();
    });
    expect(result.current?.map((u) => u.name)).toEqual(['Ân Nguyễn', 'Lê Minh', 'Trần Bình']);
    expect(result.current?.[0]).toEqual({ id: 'u-1', name: 'Ân Nguyễn' });
  });

  it('is null and does not fetch without user.read', async () => {
    sessionStore.signIn({ ...meFixture, permissions: ['site.read'] });
    const calls = mockUsers();
    const { result } = renderHook(() => useUserOptions(), { wrapper: createWrapper() });
    expect(result.current).toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(result.current).toBeNull();
    expect(calls.n).toBe(0);
  });

  it('shares one request with useUserNames', async () => {
    const calls = mockUsers();
    const wrapper = createWrapper(createTestQueryClient());
    const { result } = renderHook(() => ({ names: useUserNames(), options: useUserOptions() }), {
      wrapper,
    });
    await waitFor(() => {
      expect(result.current.names.size).toBe(3);
    });
    expect(result.current.names.get('u-3')).toBe('Lê Minh');
    expect(result.current.options).toHaveLength(3);
    expect(calls.n).toBe(1);
  });
});
