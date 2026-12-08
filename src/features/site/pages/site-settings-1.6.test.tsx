import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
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

describe('SitePage · settings 1.6', () => {
  it('splits the home tab into sub-tabs, one block at a time, kept in the URL', async () => {
    mockSite();
    const user = userEvent.setup();
    const { router } = renderPage();
    const blocks = await screen.findByRole('tablist', { name: 'Các khối trang chủ' });
    expect(
      within(blocks)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual([
      'Phần mở đầu',
      'Dải số liệu',
      'Dịch vụ',
      'Quy trình',
      'Doanh nghiệp',
      'Bài đăng mới',
    ]);
    expect(within(blocks).getByRole('tab', { name: 'Phần mở đầu' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByLabelText('Tiêu đề · dòng 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm bước' })).not.toBeInTheDocument();

    await user.click(within(blocks).getByRole('tab', { name: 'Quy trình' }));
    expect(router.state.location.search).toBe('?tab=home&block=process');
    expect(screen.getByRole('tabpanel', { name: 'Quy trình' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thêm bước' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Tiêu đề · dòng 1')).not.toBeInTheDocument();

    // Edits survive a sub-tab change; a main tab change drops the sub-tab.
    await user.type(screen.getByLabelText('Nút'), '!');
    await user.click(within(blocks).getByRole('tab', { name: 'Bài đăng mới' }));
    await user.click(within(blocks).getByRole('tab', { name: 'Quy trình' }));
    expect(screen.getByLabelText('Nút')).toHaveValue('Bắt đầu bước 1!');
    await user.click(screen.getByRole('tab', { name: 'Đội ngũ' }));
    expect(router.state.location.search).toBe('?tab=team');
  });

  it('opens the sub-tab named in the URL', async () => {
    mockSite();
    renderPage('/site?tab=home&block=biz');
    expect(await screen.findByRole('button', { name: 'Thêm lợi ích' })).toBeInTheDocument();
  });

  it('opens the first sub-tab for an unknown name', async () => {
    mockSite();
    renderPage('/site?tab=home&block=nope');
    expect(await screen.findByLabelText('Tiêu đề · dòng 1')).toBeInTheDocument();
  });

  it('edits, removes and saves process steps as one whole array', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=home&block=process');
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

  it('reorders business points by dragging, and adds one, sent back as strings', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=home&block=biz');
    // Drag point 02 above point 01 with the keyboard, as a screen reader user would.
    (await screen.findByRole('button', { name: 'Đổi thứ tự lợi ích 02' })).focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowUp}');
    await user.keyboard(' ');
    expect(screen.getByLabelText('Lợi ích 01')).toHaveValue('Xuất hoá đơn VAT');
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

  it('keeps adding past the old limits of 6 steps and 8 points (contract 1.7.0)', async () => {
    const step = { icon: 'check' as const, title: 'B', desc: '', badge: '' };
    mockSite(
      withSettings({
        processSteps: Array.from({ length: 6 }, () => step),
        bizPoints: Array.from({ length: 8 }, (_, i) => `Ý ${String(i)}`),
      }),
    );
    const user = userEvent.setup();
    renderPage('/site?tab=home&block=process');
    await user.click(await screen.findByRole('button', { name: 'Thêm bước' }));
    expect(screen.getByLabelText('Tiêu đề · Bước 07')).toBeInTheDocument();
    expect(screen.getByText('7 mục')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Doanh nghiệp' }));
    await user.click(screen.getByRole('button', { name: 'Thêm lợi ích' }));
    expect(screen.getByLabelText('Lợi ích 09')).toBeInTheDocument();
    expect(screen.getByText('9 mục')).toBeInTheDocument();
  });

  it('puts list errors on their rows, opens the first one and marks the sub-tabs', async () => {
    mockSite();
    server.use(
      mock.patch(`${BASE}/site/settings`, () =>
        problem(400, 'VALIDATION_FAILED', {
          errors: [
            { path: 'bizPoints.1', message: 'Không được để trống.' },
            { path: 'processSteps.0.title', message: 'Cần tiêu đề.' },
            { path: 'processSteps', message: 'Danh sách không hợp lệ.' },
          ],
        }),
      ),
    );
    const user = userEvent.setup();
    const { router } = renderPage();
    await user.type(await screen.findByLabelText('Tiêu đề · dòng 1'), '!');
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Không được để trống.')).toBeInTheDocument();
    // The first error's sub-tab opens; every sub-tab with an error is marked.
    expect(router.state.location.search).toBe('?tab=home&block=biz');
    expect(screen.getByLabelText('Lợi ích 02')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('tab', { name: 'Doanh nghiệp (có lỗi)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Phần mở đầu' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Quy trình (có lỗi)' }));
    expect(screen.getByLabelText('Tiêu đề · Bước 01')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Danh sách không hợp lệ.')).toBeInTheDocument();
  });

  it('shows the saved hero image, picks another and clears it', async () => {
    mockSite();
    const bodies = capturePatch();
    server.use(mock.get(`${BASE}/media`, () => HttpResponse.json(mediaListFixture)));
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('button', { name: 'Đổi ảnh' });
    const thumb = () => screen.getByTestId('hero-thumb');
    expect(thumb()).toHaveAttribute('src', 'https://cdn.lapbee.test/media/minh-400.jpg');

    await user.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
    await user.click(await screen.findByAltText('anh-1.jpg'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Chọn ảnh hero' })).not.toBeInTheDocument();
    });
    expect(thumb().getAttribute('src')).toBe(mediaItem(1).thumbUrl);

    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh' }));
    expect(screen.queryByTestId('hero-thumb')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chọn ảnh' })).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Hiện ô số liệu nổi trên ảnh' }));
    expect(screen.getByLabelText('Ô số liệu · giá trị')).toBeDisabled();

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
    const { router } = renderPage('/site?tab=team');
    const title = await screen.findByLabelText('Tiêu đề trang');
    await user.clear(title);
    await user.type(title, 'Đội ngũ LAPBEE');
    // The edit survives the move to another sub-tab; both go in one PATCH.
    await user.click(screen.getByRole('tab', { name: 'Nguyên tắc' }));
    expect(router.state.location.search).toBe('?tab=team&block=principles');
    await user.click(screen.getByRole('button', { name: 'Thêm nguyên tắc' }));
    await user.type(screen.getByLabelText('Tiêu đề · Nguyên tắc 02'), 'Bảo hành rõ ràng');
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
    // ...on the sub-tab of that field, marked as holding an error.
    expect(screen.getByRole('tab', { name: 'Kêu gọi cuối trang (có lỗi)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('splits the team and journey tabs into sub-tabs, lists included', async () => {
    mockSite();
    const user = userEvent.setup();
    const { router } = renderPage('/site?tab=team');
    const teamBlocks = await screen.findByRole('tablist', { name: 'Các khối trang Đội ngũ' });
    expect(
      within(teamBlocks)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Phần đầu trang', 'Thành viên', 'Nguyên tắc', 'SEO']);
    expect(screen.queryByRole('button', { name: 'Thêm nguyên tắc' })).not.toBeInTheDocument();
    await user.click(within(teamBlocks).getByRole('tab', { name: 'Thành viên' }));
    expect(router.state.location.search).toBe('?tab=team&block=members');
    expect(screen.getByRole('heading', { name: 'Thành viên' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Tiêu đề trang')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Hành trình' }));
    const journeyBlocks = screen.getByRole('tablist', { name: 'Các khối trang Hành trình' });
    expect(
      within(journeyBlocks)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Phần đầu trang', 'Các mốc', 'Kêu gọi cuối trang', 'SEO']);
    // A main tab change opens the first sub-tab of the new tab.
    expect(within(journeyBlocks).getByRole('tab', { name: 'Phần đầu trang' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('edits the services block heading on the home services sub-tab, above the cards', async () => {
    mockSite();
    const bodies = capturePatch();
    const user = userEvent.setup();
    renderPage('/site?tab=home&block=services');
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

  it('opens an old services tab link on the home services sub-tab', async () => {
    mockSite();
    renderPage('/site?tab=services');
    expect(await screen.findByLabelText('Tiêu đề khối')).toHaveValue('Dịch vụ');
    expect(screen.getByText('Sửa laptop')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Trang chủ' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Dịch vụ' })).toHaveAttribute('aria-selected', 'true');
    // Only the services sub-tab shows the services heading.
    expect(screen.queryByLabelText('Tiêu đề · dòng 1')).not.toBeInTheDocument();
  });

  it('shows SEO warnings of the team page under their field', async () => {
    mockSite({
      ...cleanSite,
      warnings: [{ path: 'settings.teamSeoTitle', message: 'Nên dưới 60 ký tự.' }],
    });
    renderPage('/site?tab=team&block=seo');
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
    ).toHaveAttribute('href', '/site?tab=home&block=hero');
    expect(
      within(dialog).getByRole('link', { name: 'Đội ngũ · Nguyên tắc 01: Cần tiêu đề.' }),
    ).toHaveAttribute('href', '/site?tab=team&block=principles');
  });
});
