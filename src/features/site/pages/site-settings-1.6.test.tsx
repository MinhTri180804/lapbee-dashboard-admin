import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { mediaItem, mediaListFixture } from '@/test/fixtures/media';
import { siteFixture } from '@/test/fixtures/site';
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

/** Records PATCH bodies and answers with the site. */
function capturePatch(site: SiteDto = cleanSite) {
  const bodies: unknown[] = [];
  server.use(
    mock.patch(`${BASE}/site/settings`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(site);
    }),
  );
  return bodies;
}

function renderPage(route = '/site?tab=home') {
  return renderWithProviders(<SitePage />, { route, session: { permissions: ['*'] } });
}

function preview() {
  return screen.getByRole('region', { name: 'Xem trước · Trang chủ' });
}

describe('SitePage · settings 1.6', () => {
  it('lists the home blocks as numbered jump links, the first one current', async () => {
    mockSite();
    const scroll = vi.fn();
    // jsdom has no scrollIntoView.
    Element.prototype.scrollIntoView = scroll;
    onTestFinished(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    });
    const user = userEvent.setup();
    renderPage();
    const nav = await screen.findByRole('navigation', { name: 'Các khối trang chủ' });
    const links = within(nav).getAllByRole('button');
    expect(links.map((b) => b.textContent)).toEqual([
      '01Phần mở đầu',
      '02Dải số liệu',
      '03Quy trình',
      '04Doanh nghiệp',
      '05Bài đăng mới',
    ]);
    expect(links[0]).toHaveAttribute('aria-current', 'location');
    await user.click(within(nav).getByRole('button', { name: 'Doanh nghiệp' }));
    expect(scroll).toHaveBeenCalledOnce();
    const biz = document.getElementById('site-home-biz');
    expect(scroll.mock.contexts[0]).toBe(biz);
    expect(biz).toHaveStyle({ scrollMarginTop: '16px' });
    expect(screen.getByRole('heading', { name: 'Doanh nghiệp' })).toHaveTextContent(
      '04Doanh nghiệp',
    );
  });

  it('edits, removes and saves process steps as one whole array', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    const title = await screen.findByLabelText('Tiêu đề · Bước 02');
    await user.clear(title);
    await user.type(title, 'Kiểm tra');
    const icons = screen.getByRole('group', { name: 'Biểu tượng Bước 02' });
    await user.click(within(icons).getByRole('button', { name: 'wrench' }));
    await user.click(screen.getByRole('button', { name: 'Xoá Bước 01' }));
    // The remaining step moved up with its own values.
    expect(screen.getByLabelText('Tiêu đề · Bước 01')).toHaveValue('Kiểm tra');
    expect(screen.queryByLabelText('Tiêu đề · Bước 02')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      version: 7,
      processSteps: [{ icon: 'wrench', title: 'Kiểm tra', desc: '', badge: '0đ · miễn phí' }],
    });
  });

  it('reorders and adds business points, sent back as strings', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Đưa lợi ích 02 lên' }));
    await user.click(screen.getByRole('button', { name: 'Thêm lợi ích' }));
    await user.type(screen.getByLabelText('Lợi ích 03'), 'Ưu tiên trong ngày');
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      version: 7,
      bizPoints: ['Xuất hoá đơn VAT', 'Hợp đồng bảo trì theo quý', 'Ưu tiên trong ngày'],
    });
  });

  it('stops adding at the limits: 6 steps and 8 points', async () => {
    const step = { icon: 'check' as const, title: 'B', desc: '', badge: '' };
    mockSite(
      withSettings({
        processSteps: Array.from({ length: 6 }, () => step),
        bizPoints: Array.from({ length: 8 }, (_, i) => `Ý ${String(i)}`),
      }),
    );
    renderPage();
    expect(await screen.findByRole('button', { name: 'Thêm bước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Thêm lợi ích' })).toBeDisabled();
    expect(screen.getAllByText(/^Đã đủ/)).toHaveLength(2);
  });

  it('puts list errors on the matching row, and a whole-list error under the list', async () => {
    mockSite();
    server.use(
      mock.patch(`${BASE}/site/settings`, () =>
        problem(400, 'VALIDATION_FAILED', {
          errors: [
            { path: 'bizPoints.1', message: 'Không được để trống.' },
            { path: 'processSteps.0.title', message: 'Cần tiêu đề.' },
            { path: 'processSteps', message: 'Tối đa 6 bước.' },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await user.clear(await screen.findByLabelText('Lợi ích 02'));
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Không được để trống.')).toBeInTheDocument();
    expect(screen.getByLabelText('Lợi ích 02')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Tiêu đề · Bước 01')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Tối đa 6 bước.')).toBeInTheDocument();
  });

  it('shows the saved hero image, picks another and clears it', async () => {
    mockSite();
    const bodies = capturePatch();
    server.use(mock.get(`${BASE}/media`, () => HttpResponse.json(mediaListFixture)));
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('button', { name: 'Đổi ảnh' });
    const img = () => within(preview()).getByRole('img');
    expect(img()).toHaveAttribute('src', 'https://cdn.lapbee.test/media/minh.jpg');
    expect(within(preview()).getByTestId('hero-badge')).toHaveTextContent('14+');

    await user.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await user.click(await screen.findByAltText('anh-1.jpg'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Chọn ảnh hero' })).not.toBeInTheDocument();
    });
    expect(img()).toHaveAttribute('src', 'https://cdn.lapbee.test/media/1.jpg');

    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh' }));
    expect(within(preview()).queryByRole('img')).not.toBeInTheDocument();
    expect(within(preview()).getByText('Ảnh xưởng sửa chữa')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Hiện ô số liệu nổi trên ảnh' }));
    expect(within(preview()).queryByTestId('hero-badge')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({ version: 7, heroMediaId: null, showHeroBadge: false });
    expect(mediaItem(1).id).not.toBe(siteFixture.draft.settings.heroMediaId);
  });

  it('saves the team page settings from the team tab', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=team');
    const title = await screen.findByLabelText('Tiêu đề trang');
    await user.clear(title);
    await user.type(title, 'Đội ngũ LAPBEE');
    await user.click(screen.getByRole('button', { name: 'Thêm nguyên tắc' }));
    await user.type(screen.getByLabelText('Tiêu đề · Nguyên tắc 02'), 'Bảo hành rõ ràng');
    expect(screen.queryByRole('region', { name: 'Xem trước · Trang chủ' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({
      version: 7,
      teamTitle: 'Đội ngũ LAPBEE',
      principles: [
        siteFixture.draft.settings.principles[0],
        { icon: 'check', title: 'Bảo hành rõ ràng', desc: '', proof: '' },
      ],
    });
  });

  it('jumps to the tab of the first error, e.g. a journey field', async () => {
    mockSite();
    server.use(
      mock.patch(`${BASE}/site/settings`, () =>
        problem(400, 'VALIDATION_FAILED', {
          errors: [{ path: 'journeyCta', message: 'Quá dài.' }],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage('/site?tab=general');
    await user.type(await screen.findByLabelText('Hotline'), '1');
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Quá dài.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Hành trình' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByLabelText('Nút')).toHaveAttribute('aria-invalid', 'true');
  });

  it('edits the services block heading on the services tab, above the cards', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=services');
    const title = await screen.findByLabelText('Tiêu đề khối');
    expect(title).toHaveValue('Dịch vụ');
    expect(screen.getByText('Sửa laptop')).toBeInTheDocument();
    await user.clear(title);
    await user.type(title, 'Chúng tôi sửa gì');
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({ version: 7, servicesTitle: 'Chúng tôi sửa gì' });
  });

  it('no longer shows the services heading on the home tab', async () => {
    mockSite();
    renderPage();
    await screen.findByLabelText('Tiêu đề · dòng 1');
    expect(document.querySelector('[name="servicesTitle"]')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Khối Dịch vụ' })).not.toBeInTheDocument();
  });

  it('shows SEO warnings of the team page under their field', async () => {
    mockSite({
      ...cleanSite,
      warnings: [{ path: 'settings.teamSeoTitle', message: 'Nên dưới 60 ký tự.' }],
    });
    renderPage('/site?tab=team');
    expect(await screen.findByText('Nên dưới 60 ký tự.')).toBeInTheDocument();
  });

  it('lists a deleted hero image in the publish errors, linking to the home tab', async () => {
    mockSite();
    server.use(
      mock.post(`${BASE}/site/publish`, () =>
        problem(422, 'SITE_INVALID', {
          errors: [
            { path: 'settings.heroMediaId', message: 'Ảnh không tồn tại.' },
            { path: 'settings.principles.0.title', message: 'Cần tiêu đề.' },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    renderPage('/site?tab=general');
    await screen.findByLabelText('Hotline');
    await user.click(screen.getByRole('button', { name: 'Lưu & xuất bản' }));
    const dialog = await screen.findByRole('dialog', { name: 'Chưa xuất bản được' });
    expect(
      within(dialog).getByRole('link', {
        name: 'Trang chủ · Phần mở đầu · Ảnh hero: Ảnh không tồn tại.',
      }),
    ).toHaveAttribute('href', '/site?tab=home');
    expect(
      within(dialog).getByRole('link', { name: 'Đội ngũ · Nguyên tắc 01: Cần tiêu đề.' }),
    ).toHaveAttribute('href', '/site?tab=team');
  });
});
