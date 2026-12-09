import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionStore } from '@/shared/auth/session-store';
import { THEME_STORAGE_KEY } from '@/shared/theme/theme';
import { meFixture } from '@/test/fixtures/auth';
import { postDetail, postId, postListFixture } from '@/test/fixtures/posts';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { createTestQueryClient, renderWithProviders } from '@/test/render';
import { COMPACT_SHELL_QUERY, Shell } from './layout/Shell';
import { AppProviders } from './providers';
import { routes } from './router';

// Editor.js is not needed to test the routes.
vi.mock('@/features/posts/components/editor/BlockEditor', () => ({
  BlockEditor: () => <div data-testid="block-editor" />,
}));

const BASE = 'http://localhost/admin/v1';

/** The sidebar asks for the post total (P4-9); every post-listing request is recorded. */
let postRequests: URLSearchParams[] = [];
beforeEach(() => {
  postRequests = [];
  server.use(
    mock.get(`${BASE}/posts`, ({ request }) => {
      postRequests.push(new URL(request.url).searchParams);
      return HttpResponse.json(postListFixture([], { perPage: 1 }));
    }),
    mock.get(`${BASE}/categories`, () => HttpResponse.json({ items: [] })),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function sidebar() {
  return screen.getByRole('complementary');
}

describe('Shell sidebar', () => {
  it('shows the user name and "Super admin" for *', () => {
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    const side = sidebar();
    expect(within(side).getByText('Quản trị viên')).toBeInTheDocument();
    expect(within(side).getByText('Super admin')).toBeInTheDocument();
    expect(within(side).queryByText('admin@lapbee.test')).not.toBeInTheDocument();
  });

  it('shows the email when the user is not a super admin', () => {
    renderWithProviders(<Shell />, { route: '/posts', session: { permissions: ['post.read'] } });
    const side = sidebar();
    expect(within(side).getByText('admin@lapbee.test')).toBeInTheDocument();
    expect(within(side).queryByText('Super admin')).not.toBeInTheDocument();
  });

  it('gives the user-menu trigger an explicit accessible name', () => {
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    const trigger = within(sidebar()).getByRole('button', { name: 'Tài khoản: Quản trị viên' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('lists only permitted nav items, grouped, and marks the current one', () => {
    renderWithProviders(<Shell />, { route: '/posts', session: { permissions: ['post.read'] } });
    const nav = within(sidebar()).getByRole('navigation');
    expect(within(nav).getByText('Nội dung')).toHaveClass('lb-label');
    expect(within(nav).queryByText('Quản trị')).not.toBeInTheDocument();
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent(/^Bài đăng/);
    expect(links[0]).toHaveAttribute('aria-current', 'page');
  });

  it('shows the post total next to "Bài đăng"', async () => {
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    const link = within(sidebar()).getByRole('link', { name: /Bài đăng/ });
    await waitFor(() => {
      expect(link).toHaveAccessibleName('Bài đăng, 20 bài');
    });
    expect(Object.fromEntries(postRequests[0] ?? [])).toEqual({ perPage: '1' });
  });

  it('does not ask for the post total without post.read', async () => {
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['site.read'] } });
    expect(within(sidebar()).getByRole('link', { name: 'Thông tin website' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(postRequests).toHaveLength(0);
  });

  it('logs out through POST /auth/logout and goes to /login', async () => {
    const logout = vi.fn();
    server.use(
      mock.post(`${BASE}/auth/logout`, () => {
        logout();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const { router } = renderWithProviders(<Shell />, {
      route: '/site',
      session: { permissions: ['*'] },
    });

    await user.click(within(sidebar()).getByRole('button', { name: /Quản trị viên/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('links "Tài khoản" in the user menu to /account', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    await user.click(within(sidebar()).getByRole('button', { name: /Quản trị viên/ }));
    expect(screen.getByRole('menuitem', { name: 'Tài khoản' })).toHaveAttribute('href', '/account');
  });

  it('toggles the theme: sets data-theme and persists lb-admin-theme', async () => {
    document.documentElement.dataset.theme = 'light';
    const user = userEvent.setup();
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });

    await user.click(within(sidebar()).getByRole('button', { name: 'Giao diện tối' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(within(sidebar()).getByRole('button', { name: 'Giao diện sáng' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('renders and toggles the theme when localStorage access throws', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    try {
      const user = userEvent.setup();
      renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
      await user.click(within(sidebar()).getByRole('button', { name: /Giao diện/ }));
      expect(document.documentElement.dataset.theme).toMatch(/^(light|dark)$/);
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original);
    }
  });

  it('links "Xem website" to VITE_LANDING_URL in a new tab', () => {
    vi.stubEnv('VITE_LANDING_URL', 'https://lapbee.example');
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    const link = within(sidebar()).getByRole('link', { name: /Xem website/ });
    expect(link).toHaveAttribute('href', 'https://lapbee.example');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('hides "Xem website" when VITE_LANDING_URL is empty', () => {
    vi.stubEnv('VITE_LANDING_URL', '');
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    expect(within(sidebar()).queryByRole('link', { name: /Xem website/ })).not.toBeInTheDocument();
  });
});

describe('Shell sidebar fold', () => {
  it('folds to an icon rail, keeps names for screen readers, and remembers it', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<Shell />, {
      route: '/site',
      session: { permissions: ['*'] },
    });
    await user.click(within(sidebar()).getByRole('button', { name: 'Thu gọn thanh bên' }));
    expect(localStorage.getItem('lb-admin-sidebar-collapsed')).toBe('1');
    expect(within(sidebar()).getByRole('link', { name: 'Thông tin website' })).toHaveAttribute(
      'title',
      'Thông tin website',
    );
    unmount();

    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    await user.click(within(sidebar()).getByRole('button', { name: 'Mở rộng thanh bên' }));
    expect(localStorage.getItem('lb-admin-sidebar-collapsed')).toBeNull();
  });
});

describe('Shell on tablet and phone', () => {
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query === COMPACT_SHELL_QUERY,
          media: query,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a header instead of the sidebar, with the menu closed', () => {
    renderWithProviders(<Shell />, { route: '/posts', session: { permissions: ['*'] } });
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Mở menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('opens the menu over an inert page, marks the current item, closes on navigation', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<Shell />, {
      route: '/posts',
      session: { permissions: ['*'] },
    });
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    expect(screen.getByRole('main', { hidden: true })).toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('hidden');
    const current = within(nav).getByRole('link', { name: /Bài đăng/ });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveTextContent('Bạn đang ở đây');

    await user.click(within(nav).getByRole('link', { name: /Chuyên mục/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/categories');
    });
    expect(screen.getByRole('button', { name: 'Mở menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on Escape and gives focus back to the menu button', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Shell />, { route: '/site', session: { permissions: ['*'] } });
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    await user.keyboard('{Escape}');
    const toggle = screen.getByRole('button', { name: 'Mở menu' });
    expect(toggle).toHaveFocus();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('logs out from the menu', async () => {
    server.use(mock.post(`${BASE}/auth/logout`, () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    const { router } = renderWithProviders(<Shell />, {
      route: '/site',
      session: { permissions: ['*'] },
    });
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
  });
});

describe('routes', () => {
  function renderApp(path: string, permissions: string[]) {
    server.use(
      mock.get(`${BASE}/auth/me`, () =>
        HttpResponse.json({ user: meFixture.user, permissions, csrfToken: 'c' }),
      ),
    );
    // The store has no way back to 'unknown' between tests; seed what /me will confirm.
    sessionStore.signIn({ user: meFixture.user, permissions, csrfToken: 'c' });
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <AppProviders queryClient={createTestQueryClient()}>
        <RouterProvider router={router} />
      </AppProviders>,
    );
    return router;
  }

  it('redirects / to the first allowed screen', async () => {
    const router = renderApp('/', ['media.read']);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/media');
    });
    expect(await screen.findByRole('heading', { name: 'Thư viện ảnh' })).toBeInTheDocument();
  });

  it('shows the forbidden page without the permission', async () => {
    renderApp('/users', ['post.read']);
    expect(
      await screen.findByRole('heading', { name: 'Không có quyền truy cập' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Tài khoản của bạn không có quyền xem trang này.')).toBeInTheDocument();
  });

  it('opens /system with any one of its permissions', async () => {
    renderApp('/system', ['audit.read']);
    expect(await screen.findByRole('heading', { name: 'Hệ thống' })).toBeInTheDocument();
  });

  it('lazy-loads the post editor: /posts/new needs post.create', async () => {
    renderApp('/posts/new', ['post.read']);
    expect(
      await screen.findByRole('heading', { name: 'Không có quyền truy cập' }),
    ).toBeInTheDocument();
  });

  it('opens /posts/new empty with post.create', async () => {
    renderApp('/posts/new', ['post.read', 'post.create']);
    expect(await screen.findByText('Bài mới')).toBeInTheDocument();
    expect(screen.getByTestId('block-editor')).toBeInTheDocument();
  });

  it('opens /posts/:id with post.read', async () => {
    server.use(mock.get(`${BASE}/posts/${postId(1)}`, () => HttpResponse.json(postDetail(1))));
    renderApp(`/posts/${postId(1)}`, ['post.read']);
    expect(await screen.findByDisplayValue('Bài viết số 1')).toBeInTheDocument();
    expect(screen.getByText('Sửa bài')).toBeInTheDocument();
  });

  it('shows the not-found page for unknown paths', async () => {
    renderApp('/khong-co', ['*']);
    expect(
      await screen.findByRole('heading', { name: 'Không tìm thấy trang' }),
    ).toBeInTheDocument();
  });

  it('sends anonymous users to /login?next=…', async () => {
    server.use(mock.get(`${BASE}/auth/me`, () => problem(401, 'UNAUTHENTICATED')));
    const router = createMemoryRouter(routes, { initialEntries: ['/posts'] });
    render(
      <AppProviders queryClient={createTestQueryClient()}>
        <RouterProvider router={router} />
      </AppProviders>,
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });
    expect(router.state.location.search).toBe('?next=%2Fposts');
  });
});
