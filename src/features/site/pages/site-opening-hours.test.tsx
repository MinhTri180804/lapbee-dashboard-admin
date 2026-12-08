import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { openingHoursFixture, siteFixture } from '@/test/fixtures/site';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import type { SiteDto } from '../model/types';
import { SitePage } from './SitePage';

const BASE = 'http://localhost/admin/v1';
const cleanSite: SiteDto = { ...siteFixture, dirty: false };

function withSettings(patch: Partial<SiteDto['draft']['settings']>): SiteDto {
  return {
    ...cleanSite,
    draft: { ...cleanSite.draft, settings: { ...cleanSite.draft.settings, ...patch } },
  };
}

function mockSite(site: SiteDto = cleanSite) {
  server.use(mock.get(`${BASE}/site`, () => HttpResponse.json(site)));
}

function capturePatch(site: SiteDto = cleanSite) {
  const bodies: Record<string, unknown>[] = [];
  server.use(
    mock.patch(`${BASE}/site/settings`, async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json(site);
    }),
  );
  return bodies;
}

function renderPage(route = '/site?tab=general') {
  return renderWithProviders(<SitePage />, { route, session: { permissions: ['*'] } });
}

const day = (name: string) => within(screen.getByRole('group', { name }));
const save = () => screen.getByRole('button', { name: 'Lưu nháp' });

describe('SitePage · opening hours (1.9.0)', () => {
  it('shows the common hours, the 7 days and what the website shows', async () => {
    mockSite();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });
    expect(screen.getByLabelText('Khung giờ chung: mở cửa')).toHaveValue('08:00');
    expect(screen.getByLabelText('Khung giờ chung: đóng cửa')).toHaveValue('20:00');
    expect(screen.getByLabelText('Lý do nghỉ chung')).toHaveValue('Nghỉ cuối tuần');

    expect(day('Thứ 2').getByRole('switch', { name: 'Mở' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(day('Thứ 2').getByLabelText('Thứ 2: khung giờ')).toHaveValue('default');
    expect(day('Thứ 2').getByText('08:00 – 20:00')).toBeInTheDocument();
    expect(day('Thứ 7').getByLabelText('Thứ 7: khung giờ')).toHaveValue('custom');
    expect(day('Thứ 7').getByLabelText('Thứ 7: đóng cửa')).toHaveValue('12:00');
    expect(day('Chủ nhật').getByRole('switch', { name: 'Nghỉ' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    // A closed day without its own reason shows the common one as placeholder.
    expect(day('Chủ nhật').getByLabelText('Chủ nhật: lý do nghỉ')).toHaveAttribute(
      'placeholder',
      'Nghỉ cuối tuần',
    );

    expect(screen.getByLabelText('Chuỗi hiển thị tuỳ chỉnh (để trống để tự sinh)')).toHaveValue('');
    expect(
      screen.getByText('08:00 – 20:00, Thứ 2 – Thứ 6 · 08:00 – 12:00, Thứ 7 · Chủ nhật nghỉ'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Giờ làm việc')).not.toBeInTheDocument();
  });

  it('sends the whole openingHours after a per-day change', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });

    await user.click(day('Chủ nhật').getByRole('switch', { name: 'Nghỉ' }));
    await user.selectOptions(day('Chủ nhật').getByLabelText('Chủ nhật: khung giờ'), 'custom');
    // Custom hours start from the common hours.
    expect(day('Chủ nhật').getByLabelText('Chủ nhật: mở cửa')).toHaveValue('08:00');
    const sunClose = day('Chủ nhật').getByLabelText('Chủ nhật: đóng cửa');
    await user.clear(sunClose);
    await user.type(sunClose, '1130');
    await user.selectOptions(day('Thứ 7').getByLabelText('Thứ 7: khung giờ'), 'default');
    await user.click(save());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      version: siteFixture.version,
      openingHours: {
        ...openingHoursFixture,
        days: openingHoursFixture.days.map((d) =>
          d.day === 'sat'
            ? { ...d, hours: null }
            : d.day === 'sun'
              ? { ...d, isOpen: true, hours: { open: '08:00', close: '11:30' } }
              : d,
        ),
      },
    });
  });

  it('shows a reason field for a closed day and keeps the hours of a custom one', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });

    await user.click(day('Thứ 7').getByRole('switch', { name: 'Mở' }));
    expect(day('Thứ 7').queryByLabelText('Thứ 7: khung giờ')).not.toBeInTheDocument();
    await user.type(day('Thứ 7').getByLabelText('Thứ 7: lý do nghỉ'), 'Kiểm kê');
    await user.click(save());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    const sent = bodies[0]?.openingHours as typeof openingHoursFixture;
    expect(sent.days[5]).toEqual({
      day: 'sat',
      isOpen: false,
      hours: { open: '08:00', close: '12:00' },
      closedReason: 'Kiểm kê',
    });
  });

  it('flags hours that close before they open', async () => {
    mockSite();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });
    expect(screen.queryByText('Giờ đóng cửa phải sau giờ mở cửa.')).not.toBeInTheDocument();
    const close = screen.getByLabelText('Khung giờ chung: đóng cửa');
    await user.clear(close);
    await user.type(close, '7');
    await user.tab();
    expect(close).toHaveValue('07:00');
    expect(screen.getByText('Giờ đóng cửa phải sau giờ mở cửa.')).toBeInTheDocument();
    expect(close).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Khung giờ chung: mở cửa')).not.toHaveAttribute('aria-invalid');
  });

  it('tidies a typed time on leaving the field and steps it with the arrow keys', async () => {
    mockSite();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });
    const open = screen.getByLabelText('Khung giờ chung: mở cửa');

    await user.clear(open);
    await user.type(open, '7h30');
    await user.tab();
    expect(open).toHaveValue('07:30');

    await user.click(open);
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(open).toHaveValue('07:40');
    await user.keyboard('{ArrowDown}');
    expect(open).toHaveValue('07:35');
  });

  it('flags a time off the 5-minute grid or not a time', async () => {
    mockSite();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });
    const open = day('Thứ 7').getByLabelText('Thứ 7: mở cửa');

    await user.clear(open);
    await user.type(open, '8:03');
    await user.tab();
    expect(open).toHaveValue('08:03');
    expect(day('Thứ 7').getByText('Giờ có dạng HH:MM, phút chia hết cho 5.')).toBeInTheDocument();
    expect(open).toHaveAttribute('aria-invalid', 'true');

    // Unreadable input is kept as typed so it can be fixed.
    await user.clear(open);
    await user.type(open, 'abc');
    await user.tab();
    expect(open).toHaveValue('abc');
    expect(day('Thứ 7').getByText('Giờ có dạng HH:MM, phút chia hết cho 5.')).toBeInTheDocument();

    await user.clear(open);
    await user.type(open, '0900');
    await user.tab();
    expect(open).toHaveValue('09:00');
    expect(day('Thứ 7').queryByRole('alert')).not.toBeInTheDocument();
  });

  it('starts an unconfigured site from defaults and sends them only once edited', async () => {
    mockSite(withSettings({ openingHours: null, hours: '8h - 20h', hoursDisplay: '8h - 20h' }));
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Giờ hoạt động' });

    expect(screen.getByText(/Chưa cấu hình giờ hoạt động/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xoá cấu hình giờ hoạt động' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Khung giờ chung: mở cửa')).toHaveValue('08:00');
    expect(save()).toBeDisabled();

    await user.click(day('Chủ nhật').getByRole('switch', { name: 'Mở' }));
    expect(screen.queryByText(/Chưa cấu hình giờ hoạt động/)).not.toBeInTheDocument();
    expect(screen.getByText('Website đang hiện (theo bản đã lưu)')).toBeInTheDocument();
    // The old hand-typed string still wins over the generated one.
    expect(screen.getByText(/Xoá chuỗi này để dùng giờ hoạt động ở trên/)).toBeInTheDocument();
    await user.click(save());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    const sent = bodies[0]?.openingHours as typeof openingHoursFixture;
    expect(sent.defaultHours).toEqual({ open: '08:00', close: '20:00' });
    expect(sent.closedReason).toBe('');
    expect(sent.days.map((d) => [d.day, d.isOpen, d.hours])).toEqual([
      ['mon', true, null],
      ['tue', true, null],
      ['wed', true, null],
      ['thu', true, null],
      ['fri', true, null],
      ['sat', true, null],
      ['sun', false, null],
    ]);
  });

  it('clears the configuration with openingHours: null', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Xoá cấu hình giờ hoạt động' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xoá cấu hình giờ hoạt động?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá cấu hình' }));
    expect(screen.getByText(/Chưa cấu hình giờ hoạt động/)).toBeInTheDocument();
    await user.click(save());

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({ version: siteFixture.version, openingHours: null });
  });

  it('shows server errors on the day and on the list', async () => {
    mockSite();
    server.use(
      mock.patch(`${BASE}/site/settings`, () =>
        problem(422, 'VALIDATION_FAILED', {
          errors: [
            {
              path: 'openingHours.days.5.hours.close',
              message: 'Giờ đóng cửa phải sau giờ mở cửa.',
            },
            { path: 'openingHours.days', message: 'Cần đúng 7 ngày, từ Thứ 2 đến Chủ nhật.' },
            { path: 'openingHours.days.6.closedReason', message: 'Tối đa 200 ký tự.' },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage('/site?tab=home');
    // Saved from another tab: the first error opens the general tab.
    await user.click(await screen.findByRole('switch', { name: /Hiện giờ hoạt động/ }));
    await user.click(save());

    expect(await screen.findByText('Cần đúng 7 ngày, từ Thứ 2 đến Chủ nhật.')).toBeInTheDocument();
    expect(day('Thứ 7').getByText('Giờ đóng cửa phải sau giờ mở cửa.')).toBeInTheDocument();
    expect(day('Chủ nhật').getByLabelText('Chủ nhật: lý do nghỉ')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});

describe('SitePage · opening hours publish errors (1.9.0)', () => {
  it('names the day in the SITE_INVALID dialog and links to the general tab', async () => {
    mockSite();
    server.use(
      mock.post(`${BASE}/site/publish`, () =>
        problem(422, 'SITE_INVALID', {
          errors: [
            {
              path: 'settings.openingHours.days.5.hours.close',
              message: 'Giờ đóng cửa phải sau giờ mở cửa.',
            },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage('/site?tab=home');
    await user.click(await screen.findByRole('button', { name: 'Lưu & xuất bản' }));
    const dialog = await screen.findByRole('dialog', { name: 'Chưa xuất bản được' });
    expect(
      within(dialog).getByRole('link', {
        name: 'Thông tin chung · Giờ hoạt động · Thứ 7: Giờ đóng cửa phải sau giờ mở cửa.',
      }),
    ).toHaveAttribute('href', '/site?tab=general');
  });
});

describe('SitePage · hero eyebrow hours (1.9.0)', () => {
  it('previews the eyebrow with the hours and saves the switch', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=home');
    const toggle = await screen.findByRole('switch', {
      name: 'Hiện giờ hoạt động sau dòng trạng thái',
    });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('eyebrow-preview')).toHaveTextContent(
      'Dịch vụ laptop · 08:00 – 20:00, Thứ 2 – Thứ 6 · 08:00 – 12:00, Thứ 7 · Chủ nhật nghỉ',
    );
    expect(screen.getByText(/Bỏ phần giờ gõ tay/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Dòng trạng thái'), '!');
    expect(screen.getByTestId('eyebrow-preview')).toHaveTextContent(/^Dịch vụ laptop! · 08:00/);

    await user.click(toggle);
    expect(screen.queryByTestId('eyebrow-preview')).not.toBeInTheDocument();
    await user.click(save());
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      version: siteFixture.version,
      eyebrow: 'Dịch vụ laptop!',
      eyebrowShowHours: false,
    });
  });

  it('says when there are no hours to show, and locks the switch with the eyebrow off', async () => {
    mockSite(withSettings({ hoursDisplay: '', openingHours: null }));
    const user = userEvent.setup();
    renderPage('/site?tab=home');
    await screen.findByRole('switch', { name: 'Hiện giờ hoạt động sau dòng trạng thái' });
    expect(screen.getByTestId('eyebrow-preview')).toHaveTextContent(/^Dịch vụ laptop$/);
    expect(screen.getByText(/Chưa có giờ hoạt động để hiện/)).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: 'Hiện dòng trạng thái nhận máy' }));
    expect(
      screen.getByRole('switch', { name: 'Hiện giờ hoạt động sau dòng trạng thái' }),
    ).toBeDisabled();
  });
});
