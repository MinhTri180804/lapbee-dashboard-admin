import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  auditPageFixture,
  failureItem,
  failurePageFixture,
  tokenFixtures,
} from '@/test/fixtures/system';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { SystemPage } from './SystemPage';

const BASE = 'http://localhost/admin/v1';
const ALL = ['system.manage_tokens', 'audit.read', 'system.read'];

function handlers() {
  const failureCalls: URLSearchParams[] = [];
  server.use(
    mock.get(`${BASE}/api-tokens`, () => HttpResponse.json(tokenFixtures)),
    mock.get(`${BASE}/audit-logs`, () => HttpResponse.json(auditPageFixture)),
    mock.get(`${BASE}/delivery/failures`, ({ request }) => {
      failureCalls.push(new URL(request.url).searchParams);
      return HttpResponse.json(failurePageFixture);
    }),
  );
  return failureCalls;
}

function renderPage(route = '/system', permissions: string[] = ALL) {
  return renderWithProviders(<SystemPage />, { route, session: { permissions } });
}

describe('SystemPage', () => {
  it('shows the three tabs, defaults to Token API and writes ?tab= on switching', async () => {
    handlers();
    const user = userEvent.setup();
    const { router } = renderPage();
    expect(screen.getByText('Quản trị · Hệ thống')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hệ thống' })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Token API', 'Nhật ký thao tác', 'Webhook lỗi']);
    expect(screen.getByRole('tab', { name: 'Token API' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Landing production')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Nhật ký thao tác' }));
    expect(router.state.location.search).toBe('?tab=audit');
  });

  it('drops the previous tab params when switching', async () => {
    handlers();
    const user = userEvent.setup();
    const { router } = renderPage('/system?tab=audit&page=2&action=post.published');
    await user.click(screen.getByRole('tab', { name: 'Webhook lỗi' }));
    expect(router.state.location.search).toBe('?tab=webhooks');
  });

  it('shows only permitted tabs and replaces an unpermitted ?tab=', async () => {
    handlers();
    const { router } = renderPage('/system?tab=tokens&x=1', ['audit.read']);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Nhật ký thao tác']);
    await waitFor(() => {
      expect(router.state.location.search).toBe('?tab=audit');
    });
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('tab', { name: 'Nhật ký thao tác' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('replaces a garbage ?tab= with the first visible tab', async () => {
    handlers();
    const { router } = renderPage('/system?tab=nope', ['system.read']);
    await waitFor(() => {
      expect(router.state.location.search).toBe('?tab=webhooks');
    });
    expect((await screen.findAllByText('Bad gateway')).length).toBe(2);
  });

  describe('webhooks tab', () => {
    it('renders tags, status code placeholder, truncated error with a title', async () => {
      const long = 'x'.repeat(200);
      server.use(
        mock.get(`${BASE}/delivery/failures`, () =>
          HttpResponse.json({
            items: [
              failureItem(1, { lastError: long }),
              failureItem(2, { lastStatusCode: null, finishedAt: null, lastError: null }),
            ],
            total: 2,
            page: 1,
            perPage: 20,
          }),
        ),
      );
      renderPage('/system?tab=webhooks', ['system.read']);
      expect(
        await screen.findByText(
          'Các lần báo landing làm mới nội dung bị lỗi sau khi đã thử lại hết lượt.',
        ),
      ).toBeInTheDocument();
      const rows = await screen.findAllByRole('row');
      const first = within(rows[1] as HTMLElement);
      expect(first.getAllByText('site').length).toBeGreaterThan(0);
      expect(first.getByText('posts')).toBeInTheDocument();
      expect(first.getByText('502')).toBeInTheDocument();
      const err = first.getByTitle(long);
      expect(err.textContent.endsWith('…')).toBe(true);
      expect(err.textContent.length).toBeLessThan(long.length);
      const second = within(rows[2] as HTMLElement);
      expect(second.getAllByText('—').length).toBeGreaterThan(0);
    });

    it('requests page 2 from wpage and keeps tab in the URL', async () => {
      const calls = handlers();
      const user = userEvent.setup();
      server.use(
        mock.get(`${BASE}/delivery/failures`, ({ request }) => {
          calls.push(new URL(request.url).searchParams);
          return HttpResponse.json({ ...failurePageFixture, total: 45, page: 1 });
        }),
      );
      const { router } = renderPage('/system?tab=webhooks', ['system.read']);
      await screen.findByText('Hiển thị 1–20 trên 45 mục');
      await user.click(screen.getByRole('button', { name: 'Trang sau' }));
      await waitFor(() => {
        expect(calls.at(-1)?.get('page')).toBe('2');
      });
      expect(router.state.location.search).toBe('?tab=webhooks&wpage=2');
    });

    it('past the end shows the empty state with a way back to page 1', async () => {
      const user = userEvent.setup();
      server.use(
        mock.get(`${BASE}/delivery/failures`, () =>
          HttpResponse.json({ items: [], total: 3, page: 9, perPage: 20 }),
        ),
      );
      const { router } = renderPage('/system?tab=webhooks&wpage=9', ['system.read']);
      await user.click(await screen.findByRole('button', { name: 'Về trang 1' }));
      expect(router.state.location.search).toBe('?tab=webhooks');
    });

    it('empty list', async () => {
      server.use(
        mock.get(`${BASE}/delivery/failures`, () =>
          HttpResponse.json({ items: [], total: 0, page: 1, perPage: 20 }),
        ),
      );
      renderPage('/system?tab=webhooks', ['system.read']);
      expect(await screen.findByText('Không có lần gửi nào bị lỗi.')).toBeInTheDocument();
    });

    it('error without data', async () => {
      server.use(
        mock.get(`${BASE}/delivery/failures`, () =>
          HttpResponse.json({ code: 'INTERNAL', message: 'x' }, { status: 500 }),
        ),
      );
      renderPage('/system?tab=webhooks', ['system.read']);
      expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được');
    });
  });
});
