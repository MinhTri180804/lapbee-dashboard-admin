import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { auditItem, auditPageFixture } from '@/test/fixtures/system';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import type { AuditItem } from '../model/adapters';
import { auditFiltersFromSearch } from '../model/audit-search';
import { AuditTab } from './AuditTab';
import { DataTree } from './DataTree';

const BASE = 'http://localhost/admin/v1';
const ACTOR = '30000000-0000-4000-a000-000000000001';
const OTHER = '30000000-0000-4000-a000-000000000002';
const RANGE_ERROR = 'Ngày bắt đầu phải trước ngày kết thúc.';
const NO_USER_READ = 'Cần quyền xem người dùng để lọc theo người';

type Captured = { calls: URLSearchParams[] };

function auditHandler(
  page: { items: AuditItem[]; total: number; page: number; perPage: number } = auditPageFixture,
): Captured {
  const captured: Captured = { calls: [] };
  server.use(
    mock.get(`${BASE}/audit-logs`, ({ request }) => {
      captured.calls.push(new URL(request.url).searchParams);
      return HttpResponse.json(page);
    }),
  );
  return captured;
}

function usersHandler() {
  server.use(
    mock.get(`${BASE}/users`, () =>
      HttpResponse.json({
        items: [
          {
            id: ACTOR,
            email: 'a@lapbee.test',
            name: 'Ân Nguyễn',
            status: 'active',
            roleIds: [],
            version: 1,
          },
          {
            id: OTHER,
            email: 'b@lapbee.test',
            name: 'Bình Trần',
            status: 'active',
            roleIds: [],
            version: 1,
          },
        ],
        total: 2,
        page: 1,
        perPage: 100,
      }),
    ),
  );
}

function renderTab(
  route = '/system?tab=audit',
  permissions: string[] = ['audit.read', 'user.read'],
) {
  return renderWithProviders(<AuditTab />, { route, session: { permissions } });
}

const last = (c: Captured) => c.calls.at(-1) ?? new URLSearchParams();

describe('auditFiltersFromSearch', () => {
  it('keeps valid values and drops invalid ones', () => {
    expect(
      auditFiltersFromSearch(
        new URLSearchParams(
          `actor=${ACTOR}&action=post.published&from=2026-12-01&to=2026-12-03&page=2`,
        ),
        { canReadUsers: true },
      ),
    ).toEqual({
      actor: ACTOR,
      action: 'post.published',
      from: '2026-12-01',
      to: '2026-12-03',
      page: 2,
    });
    expect(
      auditFiltersFromSearch(
        new URLSearchParams('actor=nope&action=evil.thing&from=2026-02-30&to=03.12.2026&page=-1'),
        { canReadUsers: true },
      ),
    ).toEqual({ actor: null, action: null, from: null, to: null, page: 1 });
    expect(
      auditFiltersFromSearch(new URLSearchParams('from=0002-12-03&to=0202-12-03'), {
        canReadUsers: true,
      }),
    ).toMatchObject({ from: null, to: null });
  });

  it('ignores the actor without user.read, since the disabled picker could not clear it', () => {
    expect(
      auditFiltersFromSearch(new URLSearchParams(`actor=${ACTOR}&action=post.published`), {
        canReadUsers: false,
      }),
    ).toMatchObject({ actor: null, action: 'post.published' });
  });
});

describe('AuditTab', () => {
  it('shows names, Hệ thống for a null actor, labels and raw unknown actions', async () => {
    auditHandler();
    usersHandler();
    renderTab();
    const rows = (await screen.findAllByRole('row')).slice(1);
    await waitFor(() => {
      expect(within(rows[0] as HTMLElement).getByText('Ân Nguyễn')).toBeInTheDocument();
    });
    const first = rows[0] as HTMLElement;
    expect(within(first).getByText('Xuất bản bài viết')).toBeInTheDocument();
    expect(within(first).getByText('post.published')).toBeInTheDocument();
    expect(within(first).getByText('post #40000000')).toBeInTheDocument();
    expect(within(first).getByText('203.0.113.7')).toBeInTheDocument();
    expect(within(first).getByText('09:15 · 03.12.2026')).toBeInTheDocument();
    const second = rows[1] as HTMLElement;
    expect(within(second).getByText('Hệ thống')).toBeInTheDocument();
    expect(within(second).getByText('x.unknown')).toBeInTheDocument();
    expect(screen.getByText('Hiển thị 1–2 trên 2 mục')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    auditHandler({ items: [], total: 0, page: 1, perPage: 20 });
    usersHandler();
    renderTab();
    expect(await screen.findByText('Không có hoạt động nào phù hợp.')).toBeInTheDocument();
  });

  it('filters by action on page 1 and keeps the tab param', async () => {
    const captured = auditHandler();
    usersHandler();
    const user = userEvent.setup();
    const { router } = renderTab('/system?tab=audit&page=3');
    expect(await screen.findByText('Không có hoạt động ở trang này.')).toBeInTheDocument();
    expect(last(captured).get('page')).toBe('3');
    const select = screen.getByLabelText('Hành động');
    expect(within(select).getByRole('option', { name: 'Tất cả hành động' })).toBeInTheDocument();
    await user.selectOptions(select, 'post.published');
    await waitFor(() => {
      expect(last(captured).get('action')).toBe('post.published');
    });
    expect(last(captured).get('page')).toBe('1');
    expect(last(captured).get('perPage')).toBe('20');
    const sp = router.state.location.search;
    expect(new URLSearchParams(sp).get('tab')).toBe('audit');
    expect(new URLSearchParams(sp).get('action')).toBe('post.published');
    expect(new URLSearchParams(sp).has('page')).toBe(false);
  });

  it('sends the date range in Vietnam time', async () => {
    const captured = auditHandler();
    usersHandler();
    const { router } = renderTab();
    await screen.findAllByText('post #40000000');
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-03' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-03' } });
    await waitFor(() => {
      expect(last(captured).get('to')).toBe('2026-12-03T23:59:59.999+07:00');
    });
    expect(last(captured).get('from')).toBe('2026-12-03T00:00:00+07:00');
    const sp = new URLSearchParams(router.state.location.search);
    expect(sp.get('from')).toBe('2026-12-03');
    expect(sp.get('to')).toBe('2026-12-03');
    expect(sp.get('tab')).toBe('audit');
  });

  it('reports a reversed range and does not send it', async () => {
    const captured = auditHandler();
    usersHandler();
    renderTab('/system?tab=audit&to=2026-12-01');
    await screen.findAllByText('post #40000000');
    const before = captured.calls.length;
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-05' } });
    expect(await screen.findByText(RANGE_ERROR)).toBeInTheDocument();
    expect(screen.queryAllByText('post #40000000')).toEqual([]);
    await new Promise((r) => setTimeout(r, 50));
    expect(captured.calls.length).toBe(before);
    expect(captured.calls.some((c) => c.get('from')?.startsWith('2026-12-05'))).toBe(false);
  });

  it('filters by actor from the user list', async () => {
    const captured = auditHandler();
    usersHandler();
    const user = userEvent.setup();
    const { router } = renderTab();
    const select = screen.getByLabelText('Người thực hiện');
    expect(select).toBeEnabled();
    await within(select).findByRole('option', { name: 'Bình Trần' });
    await user.selectOptions(select, OTHER);
    await waitFor(() => {
      expect(last(captured).get('actor')).toBe(OTHER);
    });
    expect(new URLSearchParams(router.state.location.search).get('actor')).toBe(OTHER);
  });

  it('without user.read disables the actor filter and shows short ids', async () => {
    auditHandler();
    renderTab('/system?tab=audit', ['audit.read']);
    const select = screen.getByLabelText('Người thực hiện');
    expect(select).toBeDisabled();
    expect(screen.getByTitle(NO_USER_READ)).toContainElement(select);
    const rows = (await screen.findAllByRole('row')).slice(1);
    expect(within(rows[0] as HTMLElement).getByText('30000000')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('Hệ thống')).toBeInTheDocument();
  });

  it('without user.read does not send an actor from the URL', async () => {
    const captured = auditHandler();
    renderTab(`/system?tab=audit&actor=${ACTOR}`, ['audit.read']);
    await screen.findAllByRole('row');
    await waitFor(() => {
      expect(captured.calls.length).toBeGreaterThan(0);
    });
    expect(captured.calls.every((c) => !c.has('actor'))).toBe(true);
    expect(screen.getByLabelText('Người thực hiện')).toHaveValue('');
  });

  it('opens the detail panel with the data as plain text', async () => {
    const item = auditItem(1, {
      data: {
        html: '<b>x</b>',
        password: '[REDACTED]',
        tags: [['a', 'b'], { n: 1 }],
        empty: null,
        ok: true,
      },
    });
    auditHandler({ items: [item], total: 1, page: 1, perPage: 20 });
    usersHandler();
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /Xem chi tiết/ }));
    const panel = screen.getByRole('complementary', { name: 'Xuất bản bài viết' });
    expect(within(panel).getByText('<b>x</b>')).toBeInTheDocument();
    expect(panel.querySelector('b')).toBeNull();
    expect(within(panel).getByText('[REDACTED]')).toBeInTheDocument();
    expect(within(panel).getByText('40000000-0000-4000-a000-000000000001')).toBeInTheDocument();
    expect(within(panel).getByText('Mozilla/5.0 (Macintosh)')).toBeInTheDocument();
    expect(within(panel).getByText('null')).toBeInTheDocument();
    expect(within(panel).getByText('true')).toBeInTheDocument();
    expect(within(panel).getAllByText('[0]').length).toBeGreaterThan(0);
    expect(within(panel).getByText('b')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('ignores a year still being typed and replaces history for date changes', async () => {
    const captured = auditHandler();
    usersHandler();
    const { router } = renderTab();
    await screen.findAllByText('post #40000000');
    const input = screen.getByLabelText('Từ ngày');
    fireEvent.change(input, { target: { value: '0002-12-03' } });
    expect(input).toHaveValue('0002-12-03');
    fireEvent.change(input, { target: { value: '2026-12-03' } });
    await waitFor(() => {
      expect(last(captured).get('from')).toBe('2026-12-03T00:00:00+07:00');
    });
    expect(captured.calls.some((c) => c.get('from')?.startsWith('0002'))).toBe(false);
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.queryByText(RANGE_ERROR)).toBeNull();
  });

  it('closes the panel on a filter change and returns focus to the row on close', async () => {
    auditHandler();
    usersHandler();
    const user = userEvent.setup();
    renderTab();
    const [opener] = await screen.findAllByRole('button', { name: /Xem chi tiết/ });
    await user.click(opener as HTMLElement);
    const panel = screen.getByRole('complementary');
    await user.click(within(panel).getByRole('button', { name: 'Đóng' }));
    expect(opener).toHaveFocus();
    await user.click(opener as HTMLElement);
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Hành động'), 'post.deleted');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('DataTree', () => {
  it('stops at depth 6', () => {
    let deep: unknown = 'bottom';
    for (let i = 0; i < 10; i += 1) deep = { [`k${String(i)}`]: deep };
    renderWithProviders(<DataTree value={deep} />);
    expect(screen.getByText('k9')).toBeInTheDocument();
    expect(screen.getByText('k4')).toBeInTheDocument();
    expect(screen.queryByText('k3')).toBeNull();
    expect(screen.getByText('…')).toBeInTheDocument();
    expect(screen.queryByText('bottom')).toBeNull();
  });

  it('caps each object or array at 200 entries', () => {
    renderWithProviders(<DataTree value={Array.from({ length: 250 }, (_, i) => i)} />);
    expect(screen.getByText('[199]')).toBeInTheDocument();
    expect(screen.queryByText('[200]')).toBeNull();
    expect(screen.getByText('… (+50)')).toBeInTheDocument();
  });

  it('renders primitives and empty containers', () => {
    renderWithProviders(<DataTree value={{ a: 1, b: [], c: {} }} />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('[]')).toBeInTheDocument();
    expect(screen.getByText('{}')).toBeInTheDocument();
  });
});
