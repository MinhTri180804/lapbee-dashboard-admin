import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { tokenFixtures } from '@/test/fixtures/system';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { TokensTab } from './TokensTab';

const BASE = 'http://localhost/admin/v1';
const SECRET = 'lbp_secret_token_value_123';
const LIMIT_TEXT = 'Đã có 2 token còn hiệu lực. Thu hồi một token trước.';

function listHandler(list: readonly unknown[] = tokenFixtures) {
  return mock.get(`${BASE}/api-tokens`, () => HttpResponse.json(list));
}

function createHandler() {
  return mock.post(`${BASE}/api-tokens`, () =>
    HttpResponse.json({ id: 'new-id', token: SECRET }, { status: 201 }),
  );
}

function renderTab() {
  return renderWithProviders(<TokensTab />, { session: {} });
}

function cacheDump(qc: ReturnType<typeof renderTab>['queryClient']): string {
  return JSON.stringify(
    qc
      .getQueryCache()
      .getAll()
      .map((q) => q.state.data),
  );
}

function mutationDump(qc: ReturnType<typeof renderTab>['queryClient']): string {
  return JSON.stringify(
    qc
      .getMutationCache()
      .getAll()
      .map((m) => m.state.data),
  );
}

async function createToken(user: ReturnType<typeof userEvent.setup>, name = 'landing-dev') {
  await user.click(await screen.findByRole('button', { name: 'Tạo token' }));
  const dialog = await screen.findByRole('dialog', { name: 'Tạo token' });
  await user.type(within(dialog).getByLabelText('Tên token'), name);
  await user.click(within(dialog).getByRole('button', { name: 'Tạo' }));
}

describe('TokensTab', () => {
  it('lists active tokens first, then revoked ones with the revoke date and no button', async () => {
    server.use(listHandler([tokenFixtures[2], tokenFixtures[0], tokenFixtures[1]]));
    renderTab();
    expect(
      screen.getByText('Token để landing đọc nội dung đã xuất bản. Tối đa 2 token còn hiệu lực.'),
    ).toBeInTheDocument();
    await screen.findByText('Landing production');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual([
      'Landing production',
      'Landing staging',
      'Token cũ',
    ]);
    const revoked = rows[2] as HTMLElement;
    expect(within(revoked).getByText('Đã thu hồi 25.10.2026')).toBeInTheDocument();
    expect(within(revoked).queryByRole('button')).toBeNull();
    expect(within(rows[1] as HTMLElement).getByText('—')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('15:30 · 02.12.2026')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    server.use(listHandler([]));
    renderTab();
    expect(await screen.findByText('Chưa có token nào.')).toBeInTheDocument();
  });

  it('disables Tạo token with a tooltip when 2 tokens are active', async () => {
    server.use(listHandler());
    renderTab();
    await screen.findByText('Landing production');
    const button = screen.getByRole('button', { name: 'Tạo token' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', LIMIT_TEXT);
  });

  it('creates a token, copies it, and drops it from the DOM and cache on close', async () => {
    server.use(listHandler([tokenFixtures[0]]), createHandler());
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const { queryClient } = renderTab();
    await createToken(user);

    const dialog = await screen.findByRole('dialog', { name: 'Token mới' });
    expect(
      within(dialog).getByText(
        'Chép token vào cấu hình landing ngay. Sau khi đóng sẽ không xem lại được.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue(SECRET)).toHaveAttribute('readonly');

    await user.click(within(dialog).getByRole('button', { name: 'Sao chép' }));
    expect(writeText).toHaveBeenCalledWith(SECRET);
    expect(await within(dialog).findByRole('button', { name: 'Đã chép' })).toBeInTheDocument();
    expect(cacheDump(queryClient)).not.toContain(SECRET);

    await user.click(within(dialog).getByRole('button', { name: 'Xong' }));
    await waitFor(() => {
      expect(screen.queryByDisplayValue(SECRET)).toBeNull();
    });
    expect(document.body.innerHTML).not.toContain(SECRET);
    expect(cacheDump(queryClient)).not.toContain(SECRET);
    await waitFor(() => {
      expect(mutationDump(queryClient)).not.toContain(SECRET);
    });
  });

  it('clears the token when the dialog is closed with Esc', async () => {
    server.use(listHandler([]), createHandler());
    const user = userEvent.setup();
    renderTab();
    await createToken(user);
    await screen.findByDisplayValue(SECRET);
    // jsdom does not emit `cancel` for Escape; dispatch it as browsers do.
    act(() => {
      screen
        .getByRole('dialog', { name: 'Token mới' })
        .dispatchEvent(new Event('cancel', { cancelable: true }));
    });
    await waitFor(() => {
      expect(screen.queryByDisplayValue(SECRET)).toBeNull();
    });
    expect(document.body.innerHTML).not.toContain(SECRET);
  });

  it('toasts when copying fails', async () => {
    server.use(listHandler([]), createHandler());
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderTab();
    await createToken(user);
    const dialog = await screen.findByRole('dialog', { name: 'Token mới' });
    await user.click(within(dialog).getByRole('button', { name: 'Sao chép' }));
    expect(
      await screen.findByText('Không chép được. Hãy chọn và chép thủ công.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sao chép' })).toBeInTheDocument();
  });

  it('shows API_TOKEN_LIMIT under the name field and keeps the dialog open', async () => {
    server.use(
      listHandler([tokenFixtures[0]]),
      mock.post(`${BASE}/api-tokens`, () => problem(409, 'API_TOKEN_LIMIT')),
    );
    const user = userEvent.setup();
    renderTab();
    await createToken(user);
    const dialog = screen.getByRole('dialog', { name: 'Tạo token' });
    expect(await within(dialog).findByText(LIMIT_TEXT)).toBeInTheDocument();
    expect(dialog).toHaveAttribute('open');
  });

  it('validates the name', async () => {
    const user = userEvent.setup();
    server.use(listHandler([]));
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Tạo token' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tạo token' });
    expect(within(dialog).getByText('Ví dụ: landing-prod')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Tạo' }));
    expect(await within(dialog).findByText('Không được để trống.')).toBeInTheDocument();
  });

  it('retries once after REAUTH_REQUIRED and shows the token once verified', async () => {
    let posts = 0;
    server.use(
      listHandler([]),
      mock.post(`${BASE}/api-tokens`, () => {
        posts += 1;
        if (posts === 1) return problem(403, 'REAUTH_REQUIRED');
        return HttpResponse.json({ id: 'new-id', token: SECRET }, { status: 201 });
      }),
      mock.post(`${BASE}/auth/reauth`, () => new HttpResponse(null, { status: 204 })),
    );
    const user = userEvent.setup();
    renderTab();
    await createToken(user);
    const reauth = await screen.findByRole('dialog', { name: 'Xác nhận mật khẩu' });
    await user.type(within(reauth).getByLabelText('Mật khẩu'), 'mat-khau-dung');
    await user.click(within(reauth).getByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByDisplayValue(SECRET)).toBeInTheDocument();
    expect(posts).toBe(2);
  });

  it('shows no toast and keeps the dialog open when re-authentication is cancelled', async () => {
    server.use(
      listHandler([]),
      mock.post(`${BASE}/api-tokens`, () => problem(403, 'REAUTH_REQUIRED')),
    );
    const user = userEvent.setup();
    renderTab();
    await createToken(user);
    const reauth = await screen.findByRole('dialog', { name: 'Xác nhận mật khẩu' });
    await user.click(within(reauth).getByRole('button', { name: 'Huỷ' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Xác nhận mật khẩu' })).toBeNull();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Tạo token' })).toHaveAttribute('open');
  });

  it('revokes a token after confirmation and reloads the list', async () => {
    let revoked = false;
    const deleted: string[] = [];
    server.use(
      mock.get(`${BASE}/api-tokens`, () =>
        HttpResponse.json(
          revoked
            ? [{ ...tokenFixtures[0], revokedAt: '2026-12-03T03:00:00.000Z' }, tokenFixtures[1]]
            : tokenFixtures.slice(0, 2),
        ),
      ),
      mock.delete(`${BASE}/api-tokens/:id`, ({ params }) => {
        deleted.push(String(params.id));
        revoked = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Thu hồi Landing production' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Thu hồi token Landing production?',
    });
    expect(
      within(dialog).getByText('Landing dùng token này sẽ không đọc được nội dung nữa.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Thu hồi' }));
    expect(await screen.findByText('Đã thu hồi token')).toBeInTheDocument();
    expect(deleted).toEqual([tokenFixtures[0]?.id]);
    expect(await screen.findByText('Đã thu hồi 03.12.2026')).toBeInTheDocument();
  });
  it('reloads the list when the token was already revoked elsewhere (404)', async () => {
    let gets = 0;
    server.use(
      mock.get(`${BASE}/api-tokens`, () => {
        gets += 1;
        return HttpResponse.json(
          gets === 1
            ? tokenFixtures.slice(0, 2)
            : [{ ...tokenFixtures[0], revokedAt: '2026-12-03T03:00:00.000Z' }, tokenFixtures[1]],
        );
      }),
      mock.delete(`${BASE}/api-tokens/:id`, () => problem(404, 'NOT_FOUND')),
    );
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Thu hồi Landing production' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Thu hồi token Landing production?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Thu hồi' }));
    expect(await screen.findByText('Đã thu hồi 03.12.2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thu hồi Landing production' })).toBeNull();
  });

  it('sends one request when the name is submitted twice while creating', async () => {
    let posts = 0;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      listHandler([]),
      mock.post(`${BASE}/api-tokens`, async () => {
        posts += 1;
        await held;
        return HttpResponse.json({ id: 'new-id', token: SECRET }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: 'Tạo token' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tạo token' });
    await user.type(within(dialog).getByLabelText('Tên token'), 'landing-dev');
    const form = dialog.querySelector('form') as HTMLFormElement;
    fireEvent.submit(form);
    await waitFor(() => {
      expect(posts).toBe(1);
    });
    fireEvent.submit(form);
    fireEvent.submit(form);
    await new Promise((resolve) => setTimeout(resolve, 50));
    release();
    expect(await screen.findByDisplayValue(SECRET)).toBeInTheDocument();
    expect(posts).toBe(1);
  });
});
