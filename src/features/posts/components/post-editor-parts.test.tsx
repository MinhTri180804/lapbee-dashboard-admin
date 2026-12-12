import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { categoryFixtures } from '@/test/fixtures/categories';
import { foldersFixture, mediaListFixture } from '@/test/fixtures/media';
import { seoSamplePost } from '@/test/fixtures/posts-seo';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import type { CoverValue } from '../model/adapters';
import { analyze } from '../model/seo';
import { CoverField } from './CoverField';
import { PublishCard, type PublishValues } from './PublishCard';
import { SeoPanel, WordCount } from './SeoPanel';
import { SerpPreview } from './SerpPreview';
import { SlugField } from './SlugField';

const BASE = 'http://localhost/admin/v1';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('SeoPanel', () => {
  it('shows the score, band, counts and grouped checks of the sample post', () => {
    const result = analyze(seoSamplePost);
    render(<SeoPanel result={result} kw="pin laptop" onKwChange={vi.fn()} readOnly={false} />);
    expect(screen.getByRole('heading', { name: 'Đánh giá SEO' })).toBeInTheDocument();
    expect(screen.getByText('94')).toBeInTheDocument();
    expect(screen.getByText('/100')).toBeInTheDocument();
    expect(screen.getByText('Tốt')).toBeInTheDocument();
    expect(screen.getByText('Không có lỗi')).toBeInTheDocument();
    expect(screen.getByText('1 gợi ý · 13 đạt')).toBeInTheDocument();
    expect(screen.getByLabelText('Từ khoá chính')).toHaveValue('pin laptop');
    expect(screen.getByLabelText('Từ khoá chính')).toHaveAttribute('placeholder', 'vd. pin laptop');
    // 14 ticks, titled by their label.
    expect(screen.getAllByTestId('seo-tick')).toHaveLength(14);
    expect(screen.getAllByTestId('seo-tick')[7]).toHaveAttribute('title', 'Độ dài nội dung');
    // Groups, warn before good.
    const seo = screen.getByRole('list', { name: 'Tối ưu tìm kiếm' });
    const items = within(seo).getAllByRole('listitem');
    expect(items).toHaveLength(11);
    expect(items[0]).toHaveTextContent('Độ dài nội dung');
    expect(items[0]).toHaveTextContent('291 từ · nên từ 300 từ.');
    expect(
      within(screen.getByRole('list', { name: 'Dễ đọc' })).getAllByRole('listitem'),
    ).toHaveLength(3);
  });

  it('counts errors, sorts bad first and emits the keyword', async () => {
    const result = analyze({ title: '', slug: '', kw: '', meta: '', body: '', alt: '' });
    const onKwChange = vi.fn();
    const user = userEvent.setup();
    render(<SeoPanel result={result} kw="" onKwChange={onKwChange} readOnly={false} />);
    const bad = result.checks.filter((c) => c.status === 'bad').length;
    expect(screen.getByText(`${String(bad)} lỗi cần sửa`)).toBeInTheDocument();
    expect(screen.getByText('Kém')).toBeInTheDocument();
    const seo = within(screen.getByRole('list', { name: 'Tối ưu tìm kiếm' })).getAllByRole(
      'listitem',
    );
    expect(seo[0]).toHaveAttribute('data-status', 'bad');
    expect(seo.at(-1)).toHaveAttribute('data-status', 'warn');
    await user.type(screen.getByLabelText('Từ khoá chính'), 'p');
    expect(onKwChange).toHaveBeenLastCalledWith('p');
  });

  it('disables the keyword when read only', () => {
    render(
      <SeoPanel result={analyze(seoSamplePost)} kw="pin laptop" onKwChange={vi.fn()} readOnly />,
    );
    expect(screen.getByLabelText('Từ khoá chính')).toBeDisabled();
  });

  it('WordCount shows words and reading time', () => {
    render(<WordCount result={analyze(seoSamplePost)} />);
    expect(screen.getByText('291 từ · 1 phút đọc')).toBeInTheDocument();
  });
});

const serpBase = {
  title: '5 dấu hiệu pin laptop cần được thay',
  slug: '5-dau-hieu',
  meta: '',
  excerpt: '',
  date: '2026-11-20',
  onMetaChange: vi.fn(),
  onExcerptChange: vi.fn(),
  readOnly: false,
};

describe('SerpPreview', () => {
  it('cuts the title at 58 and the meta at 155 characters, with the date', () => {
    vi.stubEnv('VITE_LANDING_URL', 'https://www.lapbee.example/');
    const title = 'a'.repeat(70);
    const meta = 'b'.repeat(200);
    render(<SerpPreview {...serpBase} title={title} meta={meta} />);
    expect(screen.getByRole('heading', { name: 'Hiển thị trên Google' })).toBeInTheDocument();
    expect(screen.getByText(`${'a'.repeat(58)}… · LAPBEE`)).toBeInTheDocument();
    expect(screen.getByText('20.11.2026').parentElement).toHaveTextContent(
      `20.11.2026 — ${'b'.repeat(155)}…`,
      { normalizeWhitespace: false },
    );
    expect(screen.getByText('www.lapbee.example › bai-dang › 5-dau-hieu')).toBeInTheDocument();
    expect(screen.getByText('200 / 160')).toBeInTheDocument();
  });

  it('keeps a short title whole and falls back to lapbee.vn and …', () => {
    vi.stubEnv('VITE_LANDING_URL', '');
    render(<SerpPreview {...serpBase} slug="" />);
    expect(screen.getByText('5 dấu hiệu pin laptop cần được thay · LAPBEE')).toBeInTheDocument();
    expect(screen.getByText('lapbee.vn › bai-dang › …')).toBeInTheDocument();
  });

  it('shows the default sentence without a meta description', () => {
    render(<SerpPreview {...serpBase} />);
    expect(
      screen.getByText(
        'Chưa có mô tả meta. Google sẽ tự lấy một đoạn trong bài viết, thường không phải đoạn bạn muốn.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('0 / 160')).toBeInTheDocument();
  });

  it('edits meta and excerpt, disabled when read only', async () => {
    const onMetaChange = vi.fn();
    const onExcerptChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <SerpPreview {...serpBase} onMetaChange={onMetaChange} onExcerptChange={onExcerptChange} />,
    );
    const meta = screen.getByLabelText('Mô tả meta');
    expect(meta).toHaveAttribute('placeholder', 'Tóm tắt bài viết trong 1–2 câu, có chứa từ khoá.');
    await user.type(meta, 'x');
    expect(onMetaChange).toHaveBeenLastCalledWith('x');
    await user.type(screen.getByLabelText('Tóm tắt'), 'y');
    expect(onExcerptChange).toHaveBeenLastCalledWith('y');
    expect(screen.getByText('Để trống thì lấy đoạn đầu bài viết.')).toBeInTheDocument();
    rerender(<SerpPreview {...serpBase} readOnly />);
    expect(screen.getByLabelText('Mô tả meta')).toBeDisabled();
    expect(screen.getByLabelText('Tóm tắt')).toBeDisabled();
  });
});

type SlugProps = Parameters<typeof SlugField>[0];

function slugProps(overrides: Partial<SlugProps> = {}): SlugProps {
  return {
    title: 'Pin laptop bị phồng',
    slug: '',
    slugLocked: false,
    savedSlug: '',
    publishedOnce: false,
    onChange: vi.fn(),
    readOnly: false,
    ...overrides,
  };
}

describe('SlugField', () => {
  it('shows the auto slug when unlocked and emits a locked slug on typing', async () => {
    vi.stubEnv('VITE_LANDING_URL', 'https://lapbee.vn');
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SlugField {...slugProps({ onChange })} />);
    expect(screen.getByText('lapbee.vn/bai-dang/')).toBeInTheDocument();
    const input = screen.getByLabelText('Đường dẫn');
    expect(input).toHaveValue('pin-laptop-bi-phong');
    expect(input).toHaveAttribute('data-auto', 'true');
    expect(screen.queryByRole('button', { name: 'Tự tạo lại' })).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('19 / 60 ký tự')).toBeInTheDocument();
    await user.type(input, 'x');
    expect(onChange).toHaveBeenLastCalledWith({ slug: 'pin-laptop-bi-phongx', slugLocked: true });
  });

  it('keeps a typed slug raw while typing and normalises it on blur', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    function Harness() {
      const [v, setV] = useState({ slug: '', slugLocked: true });
      return (
        <SlugField
          {...slugProps({ ...v, slugLocked: true })}
          onChange={(c) => {
            onChange(c);
            setV(c);
          }}
        />
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText('Đường dẫn');
    await user.type(input, 'Pin Đẹp-');
    expect(input).toHaveValue('pin-đẹp-');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith({ slug: 'pin-dep', slugLocked: true });
    expect(input).toHaveValue('pin-dep');
  });

  it('Tự tạo lại unlocks a locked slug of a never published post', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SlugField {...slugProps({ slug: 'tu-go', slugLocked: true, onChange })} />);
    expect(screen.getByLabelText('Đường dẫn')).toHaveValue('tu-go');
    expect(screen.getByLabelText('Đường dẫn')).not.toHaveAttribute('data-auto');
    await user.click(screen.getByRole('button', { name: 'Tự tạo lại' }));
    expect(onChange).toHaveBeenLastCalledWith({
      slug: 'pin-laptop-bi-phong',
      slugLocked: false,
    });
  });

  it('warns when a published post changes its slug, without Tự tạo lại', () => {
    const props = slugProps({ slugLocked: true, publishedOnce: true, savedSlug: 'cu' });
    const { rerender } = render(<SlugField {...props} slug="cu" />);
    const warning = 'Đổi đường dẫn của bài đã xuất bản sẽ làm link cũ chuyển hướng.';
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tự tạo lại' })).not.toBeInTheDocument();
    rerender(<SlugField {...props} slug="moi" />);
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it('disables the field when read only and shows the error', () => {
    render(
      <SlugField
        {...slugProps({ slug: 'a', slugLocked: true, readOnly: true, error: 'Slug đã dùng.' })}
      />,
    );
    expect(screen.getByLabelText('Đường dẫn')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tự tạo lại' })).toBeDisabled();
    expect(screen.getByText('Slug đã dùng.')).toBeInTheDocument();
  });
});

function CoverHarness({
  initial = null,
  onChange,
  onPickLocal,
}: {
  initial?: CoverValue;
  onChange: (c: CoverValue) => void;
  onPickLocal: (f: File) => void;
}) {
  const [cover, setCover] = useState<CoverValue>(initial);
  return (
    <CoverField
      uploadFolder="Bài viết / bai-moi / Ảnh bìa"
      value={cover}
      alt=""
      onAltChange={vi.fn()}
      onChange={(c) => {
        onChange(c);
        setCover(c);
      }}
      onPickLocal={(file) => {
        onPickLocal(file);
        setCover({ kind: 'local', image: { key: 'k1', file, previewUrl: 'blob:preview-1' } });
      }}
      readOnly={false}
      canUpload
      canPick
    />
  );
}

describe('CoverField', () => {
  beforeEach(() => {
    server.use(
      mock.get(`${BASE}/media/folders`, () => HttpResponse.json(foldersFixture)),
      mock.get(`${BASE}/media`, () => HttpResponse.json(mediaListFixture)),
    );
  });

  it('picks from the library without an upload control', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CoverHarness onChange={onChange} onPickLocal={vi.fn()} />, {
      session: { permissions: ['media.read', 'media.upload'] },
    });
    expect(screen.getByText('Ảnh bìa · 1600 × 900')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chọn từ thư viện' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('Tải ảnh lên')).not.toBeInTheDocument();
    await user.click(await within(dialog).findByAltText('anh-1.jpg'));
    expect(onChange).toHaveBeenCalledWith({
      kind: 'media',
      mediaId: mediaListFixture.items[0]?.id,
      url: 'https://cdn.lapbee.test/media/1.jpg',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ảnh bìa' })).toHaveAttribute(
      'src',
      'https://cdn.lapbee.test/media/1.jpg',
    );
    expect(screen.queryByText('Chưa tải lên')).not.toBeInTheDocument();
  });

  it('keeps a computer image local, without any request', async () => {
    const requests: string[] = [];
    const listener = ({ request }: { request: Request }) => {
      requests.push(`${request.method} ${request.url}`);
    };
    server.events.on('request:start', listener);
    try {
      const onPickLocal = vi.fn();
      const user = userEvent.setup();
      renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
      const file = new File(['x'], 'bia.png', { type: 'image/png' });
      const input = screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' });
      expect(input).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/avif');
      await user.upload(input, file);
      // The editor opens on the 16:9 frame before the image is kept.
      expect(onPickLocal).not.toHaveBeenCalled();
      const editor = screen.getByRole('dialog', { name: 'Chỉnh ảnh' });
      expect(within(editor).getByTestId('cropper')).toHaveAttribute('data-aspect', String(16 / 9));
      await user.click(within(editor).getByRole('button', { name: 'Dùng ảnh này' }));
      expect(onPickLocal).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'bia.png', type: 'image/png' }),
      );
      expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
      expect(screen.getByText('Chưa tải lên')).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Ảnh bìa' })).toHaveAttribute('src', 'blob:preview-1');
      expect(requests).toEqual([]);
    } finally {
      server.events.removeListener('request:start', listener);
    }
  });

  it('labels the alt field and clears the file error when the cover changes from outside', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const props = {
      alt: '',
      onAltChange: vi.fn(),
      onChange: vi.fn(),
      onPickLocal: vi.fn(),
      readOnly: false,
      canUpload: true,
      canPick: true,
    };
    const { rerender } = render(
      <CoverField value={null} uploadFolder="Bài viết / bai-moi / Ảnh bìa" {...props} />,
    );
    expect(screen.getByLabelText('Văn bản thay thế cho ảnh bìa')).toBeInTheDocument();
    await user.upload(
      screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }),
      new File(['x'], 'a.gif', { type: 'image/gif' }),
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(
      <CoverField
        uploadFolder="Bài viết / bai-moi / Ảnh bìa"
        value={{ kind: 'media', mediaId: 'm1', url: 'https://cdn.example/c.jpg' }}
        {...props}
      />,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps nothing when the editor is cancelled', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    await user.upload(
      screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }),
      new File(['x'], 'bia.jpg', { type: 'image/jpeg' }),
    );
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(onPickLocal).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
    expect(screen.queryByText('Chưa tải lên')).not.toBeInTheDocument();
  });

  it('lets a file over 10 MB through once the editor has shrunk it', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'to.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }), big);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Vừa · 1280' }));
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    const kept = onPickLocal.mock.calls[0]?.[0] as File;
    expect(kept.size).toBeLessThan(10 * 1024 * 1024);
  });

  it('refuses a file over 10 MB kept as it is', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'to.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }), big);
    // The fake image is 1600 × 900: the 16:9 frame at Giữ gốc keeps the original file.
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(onPickLocal).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Ảnh vượt quá 10 MB.');
  });

  it('still refuses an edited file over 10 MB', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb, type) => {
        cb(new Blob([new Uint8Array(11 * 1024 * 1024)], { type: type ?? 'image/png' }));
      });
    try {
      renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
      await user.upload(
        screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }),
        new File(['x'], 'bia.png', { type: 'image/png' }),
      );
      await user.click(screen.getByRole('radio', { name: 'Vừa · 1280' }));
      await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
      expect(onPickLocal).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent('Ảnh vượt quá 10 MB.');
    } finally {
      toBlob.mockRestore();
    }
  });

  it('shows the validation error for a wrong file type', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup({ applyAccept: false });
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    await user.upload(
      screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' }),
      new File(['x'], 'a.gif', { type: 'image/gif' }),
    );
    expect(onPickLocal).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.');
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('Đổi ảnh shows both choices again and Bỏ ảnh clears the cover', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <CoverHarness
        initial={{ kind: 'media', mediaId: 'm1', url: 'https://cdn.example/c.jpg' }}
        onChange={onChange}
        onPickLocal={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Chọn từ thư viện' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đổi ảnh' }));
    expect(screen.getByRole('button', { name: 'Chọn từ thư viện' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải ảnh từ máy' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('tells a missing image apart and can remove it', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <CoverHarness
        initial={{ kind: 'missing', mediaId: 'm1' }}
        onChange={onChange}
        onPickLocal={vi.fn()}
      />,
    );
    expect(screen.getByText('Ảnh không còn trong thư viện.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đổi ảnh' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('edits alt and disables everything when read only', async () => {
    const onAltChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <CoverField
        uploadFolder="Bài viết / bai-moi / Ảnh bìa"
        value={null}
        alt=""
        onAltChange={onAltChange}
        onChange={vi.fn()}
        onPickLocal={vi.fn()}
        readOnly={false}
        canUpload
        canPick
      />,
    );
    const alt = screen.getByPlaceholderText('Văn bản thay thế cho ảnh bìa');
    await user.type(alt, 'a');
    expect(onAltChange).toHaveBeenLastCalledWith('a');
    rerender(
      <CoverField
        uploadFolder="Bài viết / bai-moi / Ảnh bìa"
        value={{ kind: 'media', mediaId: 'm1', url: 'https://cdn.example/c.jpg' }}
        alt=""
        onAltChange={onAltChange}
        onChange={vi.fn()}
        onPickLocal={vi.fn()}
        readOnly
        canUpload
        canPick
      />,
    );
    expect(screen.getByPlaceholderText('Văn bản thay thế cho ảnh bìa')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đổi ảnh' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bỏ ảnh' })).toBeDisabled();
  });
});

const publishValues: PublishValues = {
  date: '2026-11-20',
  categoryId: null,
  featured: false,
  noindex: false,
};

describe('PublishCard', () => {
  it('edits date, category, featured and noindex', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const [first] = categoryFixtures;
    render(
      <PublishCard
        values={publishValues}
        categories={categoryFixtures}
        categoryName={null}
        onChange={onChange}
        readOnly={false}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Xuất bản' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ngày đăng')).toHaveValue('2026-11-20');
    const select = screen.getByLabelText('Chuyên mục');
    expect(select).toHaveValue('');
    expect(
      within(select).getByRole('option', { name: 'Chưa chọn chuyên mục' }),
    ).toBeInTheDocument();
    await user.selectOptions(select, first?.id ?? '');
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: first?.id });
    await user.click(screen.getByRole('switch', { name: 'Ghim lên đầu trang Bài đăng' }));
    expect(onChange).toHaveBeenLastCalledWith({ featured: true });
    await user.click(screen.getByRole('switch', { name: 'Ẩn khỏi Google' }));
    expect(onChange).toHaveBeenLastCalledWith({ noindex: true });
  });

  it('sends null for Chưa chọn chuyên mục', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <PublishCard
        values={{ ...publishValues, categoryId: categoryFixtures[0]?.id ?? null }}
        categories={categoryFixtures}
        categoryName={null}
        onChange={onChange}
        readOnly={false}
      />,
    );
    await user.selectOptions(screen.getByLabelText('Chuyên mục'), '');
    expect(onChange).toHaveBeenLastCalledWith({ categoryId: null });
  });

  it('shows the current category read only when categories are unavailable', () => {
    render(
      <PublishCard
        values={{ ...publishValues, categoryId: 'c1' }}
        categories={null}
        categoryName="Hướng dẫn"
        onChange={vi.fn()}
        readOnly={false}
      />,
    );
    expect(screen.getByLabelText('Chuyên mục')).toHaveValue('Hướng dẫn');
    expect(screen.getByLabelText('Chuyên mục')).toHaveAttribute('readonly');
  });

  it('falls back to the category id when its name is unknown', () => {
    render(
      <PublishCard
        values={{ ...publishValues, categoryId: 'c1' }}
        categories={null}
        categoryName={null}
        onChange={vi.fn()}
        readOnly={false}
      />,
    );
    expect(screen.getByLabelText('Chuyên mục')).toHaveValue('c1');
  });

  it('disables every control when read only', () => {
    render(
      <PublishCard
        values={publishValues}
        categories={categoryFixtures}
        categoryName={null}
        onChange={vi.fn()}
        readOnly
      />,
    );
    expect(screen.getByLabelText('Ngày đăng')).toBeDisabled();
    expect(screen.getByLabelText('Chuyên mục')).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Ghim lên đầu trang Bài đăng' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Ẩn khỏi Google' })).toBeDisabled();
  });
});

describe('CoverField: paste an image', () => {
  const NAME = /^anh-dan-\d{14}\.png$/;

  function setClipboard(value: unknown) {
    Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
  }
  function clipboardWithImage() {
    const blob = new Blob(['x'], { type: 'image/png' });
    return {
      read: () => Promise.resolve([{ types: ['image/png'], getType: () => Promise.resolve(blob) }]),
    };
  }
  function pasteData(file: File) {
    return { items: [{ kind: 'file', type: file.type, getAsFile: () => file }] };
  }

  it('"Dán ảnh" opens the editor on the clipboard image, then keeps it', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    setClipboard(clipboardWithImage());
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    await user.click(screen.getByRole('button', { name: 'Dán ảnh' }));
    const editor = await screen.findByRole('dialog', { name: 'Chỉnh ảnh' });
    await user.click(within(editor).getByRole('button', { name: 'Dùng ảnh này' }));
    const kept = onPickLocal.mock.calls[0]?.[0] as File;
    expect(kept.name).toMatch(NAME);
    expect(kept.type).toBe('image/png');
  });

  it('"Dán ảnh" says so when the clipboard holds no image', async () => {
    const user = userEvent.setup();
    setClipboard({ read: () => Promise.resolve([]) });
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Dán ảnh' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bộ nhớ tạm không có ảnh.');
  });

  it('takes Ctrl/⌘+V on the empty cover', async () => {
    const onPickLocal = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={onPickLocal} />);
    const frame = screen.getByText('Ảnh bìa · 1600 × 900').parentElement as HTMLElement;
    fireEvent.paste(frame, {
      clipboardData: pasteData(new File(['x'], 'image.png', { type: 'image/png' })),
    });
    const editor = await screen.findByRole('dialog', { name: 'Chỉnh ảnh' });
    await user.click(within(editor).getByRole('button', { name: 'Dùng ảnh này' }));
    expect((onPickLocal.mock.calls[0]?.[0] as File).name).toMatch(NAME);
  });

  it('leaves a paste into the alt text field alone', () => {
    renderWithProviders(<CoverHarness onChange={vi.fn()} onPickLocal={vi.fn()} />);
    fireEvent.paste(screen.getByLabelText('Văn bản thay thế cho ảnh bìa'), {
      clipboardData: pasteData(new File(['x'], 'image.png', { type: 'image/png' })),
    });
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('refuses a pasted image without the upload permission', () => {
    render(
      <CoverField
        uploadFolder="Bài viết / bai-moi / Ảnh bìa"
        value={null}
        alt=""
        onAltChange={vi.fn()}
        onChange={vi.fn()}
        onPickLocal={vi.fn()}
        readOnly={false}
        canUpload={false}
        canPick
      />,
    );
    expect(screen.getByRole('button', { name: 'Dán ảnh' })).toBeDisabled();
    const frame = screen.getByText('Ảnh bìa · 1600 × 900').parentElement as HTMLElement;
    fireEvent.paste(frame, {
      clipboardData: pasteData(new File(['x'], 'image.png', { type: 'image/png' })),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Bạn không có quyền tải ảnh lên');
  });
});
