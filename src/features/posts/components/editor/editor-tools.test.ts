import type { BlockAPI, BlockToolConstructorOptions, PasteEvent } from '@editorjs/editorjs';
import EditorJS from '@editorjs/editorjs';
import { fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { validateImageFile, type EditedImage, type FetchRemoteOptions } from '@/features/media';
import type { LocalImage } from '../../model/adapters';
import type { EditorDoc } from '../../model/blocks';
import { createEditorConfig, editorTools, TOOL_NAMES, type ImageCallbacks } from './editor-config';
import { CalloutTool } from './tools/callout-tool';
import { CodeTool } from './tools/code-tool';
import { EmbedTool } from './tools/embed-tool';
import { ImageTool } from './tools/image-tool';

type ToolClass<D extends object, C extends object> = new (
  options: BlockToolConstructorOptions<D, C>,
) => { render(): HTMLElement; save(el: HTMLElement): unknown; validate?: (data: never) => boolean };

/** Mounts a tool the way Editor.js does: constructor, then `render()` into the page. */
function mount<D extends object, C extends object>(
  Tool: ToolClass<D, C>,
  data: Partial<D>,
  config: C = {} as C,
  readOnly = false,
) {
  const block = { id: 'blk-1', dispatchChange: vi.fn() };
  const api = { blocks: { getBlockIndex: vi.fn(() => 3), delete: vi.fn() } };
  const tool = new Tool({
    data: data as D,
    config,
    api: api as unknown as BlockToolConstructorOptions['api'],
    block: block as unknown as BlockAPI,
    readOnly,
  });
  const el = tool.render();
  document.body.append(el);
  return { tool, el, block, api, save: () => tool.save(el), view: within(el) };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('editor config', () => {
  const callbacks: ImageCallbacks = {
    pickFromLibrary: () => Promise.resolve(null),
    addLocalImage: () => 'x',
    editImage: () => Promise.resolve(null),
    fetchRemoteImage: () => Promise.resolve('x'),
    canUpload: () => true,
    canPick: () => true,
  };

  it('enables exactly the 10 block tools the backend accepts', () => {
    expect(TOOL_NAMES).toEqual([
      'paragraph',
      'header',
      'list',
      'code',
      'table',
      'callout',
      'quote',
      'image',
      'embed',
      'delimiter',
    ]);
    expect(Object.keys(editorTools(callbacks)).sort()).toEqual([...TOOL_NAMES].sort());
  });

  it('limits headings to levels 2 to 4, default 2', () => {
    const header = editorTools(callbacks).header;
    expect(header).toMatchObject({ config: { levels: [2, 3, 4], defaultLevel: 2 } });
  });

  it('translates the toolbox and the first block placeholder', () => {
    const holder = document.createElement('div');
    const config = createEditorConfig({
      holder,
      data: { blocks: [] },
      readOnly: false,
      callbacks,
      onChange: () => undefined,
    });
    expect(config.placeholder).toBe('Bắt đầu viết…');
    expect(config.i18n?.messages?.toolNames).toMatchObject({
      Text: 'Đoạn văn',
      Heading: 'Tiêu đề',
      'Unordered List': 'Danh sách',
      Code: 'Mã',
      Table: 'Bảng',
      Callout: 'Chú thích',
      Quote: 'Trích dẫn',
      Image: 'Ảnh',
      Embed: 'Nhúng',
      Delimiter: 'Đường kẻ',
    });
  });
});

describe('code tool', () => {
  it('saves { code, language } with plaintext by default', async () => {
    const { save, view, block } = mount(CodeTool, {});
    expect(view.getByLabelText('Ngôn ngữ')).toHaveValue('plaintext');
    await userEvent.type(view.getByLabelText('Mã nguồn'), 'echo 1');
    expect(block.dispatchChange).toHaveBeenCalled();
    expect(save()).toEqual({ code: 'echo 1', language: 'plaintext' });
  });

  it('reloads saved data and changes the language', async () => {
    const { save, view } = mount(CodeTool, { code: 'a < b && c', language: 'typescript' });
    expect(view.getByLabelText('Mã nguồn')).toHaveValue('a < b && c');
    expect(view.getByLabelText('Ngôn ngữ')).toHaveValue('typescript');
    await userEvent.selectOptions(view.getByLabelText('Ngôn ngữ'), 'bash');
    expect(save()).toEqual({ code: 'a < b && c', language: 'bash' });
  });

  it('falls back to plaintext for a language it does not know', () => {
    const { save } = mount(CodeTool, { code: 'x', language: 'cobol' as never });
    expect(save()).toEqual({ code: 'x', language: 'plaintext' });
  });
});

describe('callout tool', () => {
  it('saves { variant, title, message } and keeps the title as plain text', async () => {
    const { save, view } = mount(CalloutTool, {});
    expect(view.getByLabelText('Loại')).toHaveValue('info');
    expect(
      Array.from(view.getByLabelText<HTMLSelectElement>('Loại').options, (o) => o.text),
    ).toEqual(['Thông tin', 'Mẹo', 'Cảnh báo', 'Nguy hiểm']);
    await userEvent.selectOptions(view.getByLabelText('Loại'), 'warning');
    await userEvent.type(view.getByLabelText('Tiêu đề chú thích'), '<b>Lưu ý</b>');
    view.getByLabelText('Nội dung chú thích').textContent = 'Tắt nguồn trước';
    expect(save()).toEqual({
      variant: 'warning',
      title: '<b>Lưu ý</b>',
      message: 'Tắt nguồn trước',
    });
  });

  it('reloads data, rendering only the allowed inline HTML of the message', () => {
    const { save, view, el } = mount(CalloutTool, {
      variant: 'tip',
      title: 'Mẹo <i>nhỏ</i>',
      message: 'Dùng <b>khăn</b> <a href="https://lapbee.vn">mềm</a><img src=x onerror="alert(1)">',
    });
    expect(view.getByLabelText('Tiêu đề chú thích')).toHaveValue('Mẹo <i>nhỏ</i>');
    expect(el.querySelector('img')).toBeNull();
    expect(save()).toEqual({
      variant: 'tip',
      title: 'Mẹo <i>nhỏ</i>',
      message: 'Dùng <b>khăn</b> <a href="https://lapbee.vn">mềm</a>',
    });
  });
});

describe('embed tool', () => {
  const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  it('recognises a YouTube link and previews it', async () => {
    const { save, view, tool } = mount(EmbedTool, {});
    await userEvent.type(view.getByLabelText('Link nhúng'), YT);
    expect(view.getByTitle('Xem trước nội dung nhúng')).toHaveAttribute(
      'src',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    );
    expect(save()).toEqual({ service: 'youtube', source: YT, caption: '' });
    expect(tool.validate?.(save() as never)).toBe(true);
  });

  it('refuses a link of another service', async () => {
    const { view, save, tool } = mount(EmbedTool, {});
    await userEvent.type(view.getByLabelText('Link nhúng'), 'https://example.com/video');
    expect(view.getByRole('alert')).toHaveTextContent(
      'Chỉ nhận link YouTube, Vimeo, CodePen hoặc CodeSandbox.',
    );
    expect(view.queryByTitle('Xem trước nội dung nhúng')).toBeNull();
    expect(tool.validate?.(save() as never)).toBe(false);
  });

  it('rebuilds the preview from data read back from the server', () => {
    const { view, save } = mount(EmbedTool, {
      service: 'codepen',
      id: 'lapbee/abc12',
      source: 'https://codepen.io/lapbee/pen/abc12',
      embed: 'https://codepen.io/lapbee/embed/abc12?height=300',
      width: 600,
      height: 300,
      caption: 'Ví dụ <b>CSS</b>',
    });
    expect(view.getByLabelText('Link nhúng')).toHaveValue('https://codepen.io/lapbee/pen/abc12');
    expect(view.getByTitle('Xem trước nội dung nhúng').getAttribute('src')).toMatch(
      /^https:\/\/codepen\.io\/lapbee\/embed\/abc12\?/,
    );
    expect(save()).toEqual({
      service: 'codepen',
      source: 'https://codepen.io/lapbee/pen/abc12',
      caption: 'Ví dụ <b>CSS</b>',
    });
  });
});

describe('image tool', () => {
  function callbacks(over: Partial<ImageCallbacks> = {}): ImageCallbacks {
    return {
      pickFromLibrary: vi.fn(() =>
        Promise.resolve({ mediaId: 'm-1', url: 'https://cdn/a.webp', width: 800, height: 600 }),
      ),
      addLocalImage: vi.fn((file: File): LocalImage | string => {
        const error = validateImageFile(file);
        return error ?? { key: 'k1', file, previewUrl: 'blob:http://localhost/k1' };
      }),
      editImage: vi.fn((file: File) =>
        Promise.resolve<EditedImage | string | null>({ file, folder: null }),
      ),
      fetchRemoteImage: vi.fn((url: string) =>
        Promise.resolve<File | string | null>(
          new File(['r'], url.split('/').pop() ?? 'r', { type: 'image/png' }),
        ),
      ),
      canUpload: () => true,
      canPick: () => true,
      ...over,
    };
  }

  const FLAGS = { withBorder: false, stretched: false, withBackground: false };

  it('keeps a file from the computer as a local image', async () => {
    const cb = callbacks();
    const { view, save, tool } = mount(ImageTool, {}, cb);
    expect(view.getByRole('button', { name: 'Tải ảnh từ máy' })).toBeInTheDocument();
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await userEvent.upload(view.getByLabelText('Tệp ảnh'), file);
    expect(cb.addLocalImage).toHaveBeenCalledWith(file, null);
    expect(view.getByRole('img')).toHaveAttribute('src', 'blob:http://localhost/k1');
    expect(save()).toEqual({
      file: { mediaId: 'local:k1', url: 'blob:http://localhost/k1' },
      caption: '',
      ...FLAGS,
    });
    expect(tool.validate?.(save() as never)).toBe(true);
  });

  it('keeps the clipboard image from "Dán ảnh", through the editor', async () => {
    const blob = new Blob(['x'], { type: 'image/png' });
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        read: () =>
          Promise.resolve([{ types: ['image/png'], getType: () => Promise.resolve(blob) }]),
      },
      configurable: true,
    });
    const cb = callbacks();
    const { view } = mount(ImageTool, {}, cb);
    await userEvent.click(view.getByRole('button', { name: 'Dán ảnh' }));
    await waitFor(() => {
      expect(cb.addLocalImage).toHaveBeenCalled();
    });
    expect(cb.editImage).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/png' }));
    expect(view.getByRole('img')).toHaveAttribute('src', 'blob:http://localhost/k1');
  });

  it('shows the clipboard message when "Dán ảnh" finds no image', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { read: () => Promise.resolve([]) },
      configurable: true,
    });
    const { view } = mount(ImageTool, {}, callbacks());
    await userEvent.click(view.getByRole('button', { name: 'Dán ảnh' }));
    expect(await view.findByRole('alert')).toHaveTextContent('Bộ nhớ tạm không có ảnh.');
  });

  it('edits a computer image before keeping it, in the folder chosen there', async () => {
    const edited = new File(['y'], 'a.png', { type: 'image/png' });
    const folder = { id: 'f-1', label: 'Hành trình / 2024' };
    const cb = callbacks({ editImage: vi.fn(() => Promise.resolve({ file: edited, folder })) });
    const { view } = mount(ImageTool, {}, cb);
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await userEvent.upload(view.getByLabelText('Tệp ảnh'), file);
    expect(cb.editImage).toHaveBeenCalledWith(file);
    expect(cb.addLocalImage).toHaveBeenCalledWith(edited, folder);
    expect(view.getByRole('img')).toHaveAttribute('src', 'blob:http://localhost/k1');
  });

  it('keeps nothing when the edit is cancelled', async () => {
    const cb = callbacks({ editImage: vi.fn(() => Promise.resolve(null)) });
    const { view, save, tool, api } = mount(ImageTool, {}, cb);
    await userEvent.upload(
      view.getByLabelText('Tệp ảnh'),
      new File(['x'], 'a.png', { type: 'image/png' }),
    );
    expect(cb.editImage).toHaveBeenCalled();
    expect(cb.addLocalImage).not.toHaveBeenCalled();
    expect(view.queryByRole('img')).toBeNull();
    expect(view.getByRole('button', { name: 'Tải ảnh từ máy' })).toBeInTheDocument();
    expect(tool.validate?.(save() as never)).toBe(false);
    // A block made with the button stays.
    expect(api.blocks.delete).not.toHaveBeenCalled();
  });

  describe('paste', () => {
    const fileEvent = (file: File) => ({ type: 'file', detail: { file } }) as unknown as PasteEvent;
    const paste = (tool: unknown, file: File) => {
      (tool as ImageTool).onPaste(fileEvent(file));
    };

    it('takes every pasted image file, so a wrong type gets its message, and <img> with its src', () => {
      expect(ImageTool.pasteConfig).toEqual({
        files: { mimeTypes: ['image/*'] },
        tags: [{ img: { src: true } }],
      });
    });

    it('keeps a pasted block with the error the editor gives back', async () => {
      const cb = callbacks({
        editImage: vi.fn(() => Promise.resolve('Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.')),
      });
      const { view, tool, api } = mount(ImageTool, {}, cb);
      paste(tool, new File(['x'], 'a.gif', { type: 'image/gif' }));
      expect(await view.findByRole('alert')).toHaveTextContent(
        'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.',
      );
      expect(api.blocks.delete).not.toHaveBeenCalled();
    });

    it('deletes nothing when the pasted block is already gone', async () => {
      const cb = callbacks({ editImage: vi.fn(() => Promise.resolve(null)) });
      const { tool, api } = mount(ImageTool, {}, cb);
      // Editor.js answers undefined for an unknown id, and delete(undefined) removes the current block.
      api.blocks.getBlockIndex.mockReturnValue(undefined as unknown as number);
      paste(tool, new File(['x'], 'image.png', { type: 'image/png' }));
      await waitFor(() => {
        expect(api.blocks.getBlockIndex).toHaveBeenCalledWith('blk-1');
      });
      expect(api.blocks.delete).not.toHaveBeenCalled();
    });

    it('edits a pasted image and keeps it', async () => {
      const edited = new File(['y'], 'image.png', { type: 'image/png' });
      const cb = callbacks({
        editImage: vi.fn(() => Promise.resolve({ file: edited, folder: null })),
      });
      const { view, tool } = mount(ImageTool, {}, cb);
      const file = new File(['x'], 'image.png', { type: 'image/png' });
      paste(tool, file);
      await waitFor(() => {
        expect(view.getByRole('img')).toHaveAttribute('src', 'blob:http://localhost/k1');
      });
      expect(cb.editImage).toHaveBeenCalledWith(file);
      expect(cb.addLocalImage).toHaveBeenCalledWith(edited, null);
    });

    it('removes the pasted block when the edit is cancelled', async () => {
      const cb = callbacks({ editImage: vi.fn(() => Promise.resolve(null)) });
      const { tool, api } = mount(ImageTool, {}, cb);
      paste(tool, new File(['x'], 'image.png', { type: 'image/png' }));
      await waitFor(() => {
        expect(api.blocks.delete).toHaveBeenCalledWith(3);
      });
      expect(api.blocks.getBlockIndex).toHaveBeenCalledWith('blk-1');
      expect(cb.addLocalImage).not.toHaveBeenCalled();
    });

    it('refuses a paste without upload permission', () => {
      const cb = callbacks({ canUpload: () => false });
      const { view, tool, api } = mount(ImageTool, {}, cb);
      paste(tool, new File(['x'], 'image.png', { type: 'image/png' }));
      expect(cb.editImage).not.toHaveBeenCalled();
      expect(view.getByRole('alert')).toHaveTextContent('Bạn không có quyền tải ảnh lên');
      expect(api.blocks.delete).not.toHaveBeenCalled();
    });
  });

  describe('pasted <img> (an article copied with its pictures)', () => {
    const pasteImg = (tool: unknown, src: string | null) => {
      const img = document.createElement('img');
      if (src !== null) img.setAttribute('src', src);
      (tool as ImageTool).onPaste({ type: 'tag', detail: { data: img } } as unknown as PasteEvent);
    };

    it('fetches a web image through the server, edits it and keeps it', async () => {
      let answer: (f: File | string | null) => void = () => undefined;
      const fetched = new File(['r'], 'hoa.png', { type: 'image/png' });
      const cb = callbacks({
        fetchRemoteImage: vi.fn(
          () =>
            new Promise<File | string | null>((resolve) => {
              answer = resolve;
            }),
        ),
      });
      const { view, tool, block } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      expect(cb.fetchRemoteImage).toHaveBeenCalledWith(
        'https://cdn.example.com/hoa.jpg',
        expect.anything(),
      );
      expect(view.getByRole('status')).toHaveTextContent('Đang lấy ảnh từ cdn.example.com');
      expect(view.queryByRole('button', { name: 'Tải ảnh từ máy' })).toBeNull();
      answer(fetched);
      await waitFor(() => {
        expect(view.getByRole('img')).toHaveAttribute('src', 'blob:http://localhost/k1');
      });
      expect(cb.editImage).toHaveBeenCalledWith(fetched);
      expect(cb.addLocalImage).toHaveBeenCalledWith(fetched, null);
      expect(view.queryByRole('status')).toBeNull();
      expect(block.dispatchChange).toHaveBeenCalled();
    });

    it('reads an inlined data image without the server', async () => {
      const cb = callbacks();
      const { view, tool } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'data:image/png;base64,iVBORw0KGgo=');
      await waitFor(() => {
        expect(view.getByRole('img')).toBeInTheDocument();
      });
      expect(cb.fetchRemoteImage).not.toHaveBeenCalled();
      expect(cb.editImage).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/png' }));
    });

    it('keeps the block with the reason and the source link when the fetch fails', async () => {
      const cb = callbacks({
        fetchRemoteImage: vi.fn(() => Promise.resolve('Không được tải ảnh từ địa chỉ này.')),
      });
      const { view, tool, api } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      expect(await view.findByRole('alert')).toHaveTextContent(
        'Không được tải ảnh từ địa chỉ này.',
      );
      const link = view.getByRole('link', { name: 'https://cdn.example.com/hoa.jpg' });
      expect(link).toHaveAttribute('href', 'https://cdn.example.com/hoa.jpg');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(view.getByRole('button', { name: 'Tải ảnh từ máy' })).toBeInTheDocument();
      expect(cb.editImage).not.toHaveBeenCalled();
      expect(api.blocks.delete).not.toHaveBeenCalled();
    });

    it('explains an image that only exists on the source machine (Word)', () => {
      const cb = callbacks();
      const { view, tool } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'file:///C:/Users/a/AppData/Local/Temp/image001.png');
      expect(view.getByRole('alert')).toHaveTextContent('Không lấy được ảnh này');
      expect(view.queryByRole('link')).toBeNull();
      expect(cb.fetchRemoteImage).not.toHaveBeenCalled();
    });

    it('removes the block when the admin cancels the edit of a pasted image', async () => {
      const cb = callbacks({ editImage: vi.fn(() => Promise.resolve(null)) });
      const { tool, api } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      await waitFor(() => {
        expect(api.blocks.delete).toHaveBeenCalledWith(3);
      });
      expect(cb.addLocalImage).not.toHaveBeenCalled();
    });

    it('refuses without upload permission, fetching nothing', () => {
      const cb = callbacks({ canUpload: () => false });
      const { view, tool } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      expect(view.getByRole('alert')).toHaveTextContent('Bạn không có quyền tải ảnh lên');
      expect(cb.fetchRemoteImage).not.toHaveBeenCalled();
    });

    it('counts down while the server is busy, then fetches again', async () => {
      let opts: FetchRemoteOptions = {};
      let answer: (f: File | string | null) => void = () => undefined;
      const cb = callbacks({
        fetchRemoteImage: vi.fn((_url: string, o?: FetchRemoteOptions) => {
          opts = o ?? {};
          return new Promise<File | string | null>((resolve) => {
            answer = resolve;
          });
        }),
      });
      const { view, tool } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      opts.onWait?.(3);
      expect(view.getByRole('status')).toHaveTextContent('Máy chủ đang bận, thử lại sau 3 giây…');
      opts.onWait?.(1);
      expect(view.getByRole('status')).toHaveTextContent('thử lại sau 1 giây…');
      opts.onWait?.(0);
      expect(view.getByRole('status')).toHaveTextContent('Đang lấy ảnh từ cdn.example.com');
      answer(new File(['r'], 'hoa.png', { type: 'image/png' }));
      await waitFor(() => {
        expect(view.getByRole('img')).toBeInTheDocument();
      });
    });

    it('aborts the fetch when the block is removed, and then does nothing', async () => {
      let signal: AbortSignal | undefined;
      let answer: (f: File | string | null) => void = () => undefined;
      const cb = callbacks({
        fetchRemoteImage: vi.fn((_url: string, o?: FetchRemoteOptions) => {
          signal = o?.signal;
          return new Promise<File | string | null>((resolve) => {
            answer = resolve;
          });
        }),
      });
      const { tool, api } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      expect(signal?.aborted).toBe(false);
      const removed: unknown = tool;
      (removed as ImageTool).destroy();
      expect(signal?.aborted).toBe(true);
      answer(null);
      await Promise.resolve();
      await Promise.resolve();
      expect(cb.editImage).not.toHaveBeenCalled();
      expect(api.blocks.delete).not.toHaveBeenCalled();
    });

    it('saves nothing while the image is still being fetched', () => {
      const cb = callbacks({
        fetchRemoteImage: vi.fn(() => new Promise<File | string | null>(() => undefined)),
      });
      const { tool, save } = mount(ImageTool, {}, cb);
      pasteImg(tool, 'https://cdn.example.com/hoa.jpg');
      expect(tool.validate?.(save() as never)).toBe(false);
    });
  });

  it('shows the error the editor gives back', async () => {
    const cb = callbacks({
      editImage: vi.fn(() => Promise.resolve('Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.')),
    });
    const { view } = mount(ImageTool, {}, cb);
    await userEvent.upload(
      view.getByLabelText('Tệp ảnh'),
      new File(['x'], 'a.png', { type: 'image/png' }),
    );
    expect(await view.findByRole('alert')).toHaveTextContent(
      'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.',
    );
    expect(cb.addLocalImage).not.toHaveBeenCalled();
  });

  it('shows the error of a file that is too large', async () => {
    const { view, save, tool } = mount(ImageTool, {}, callbacks());
    const big = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
    fireEvent.change(view.getByLabelText('Tệp ảnh'), { target: { files: [big] } });
    expect(await view.findByRole('alert')).toHaveTextContent('Ảnh vượt quá 10 MB.');
    expect(view.queryByRole('img')).toBeNull();
    expect(tool.validate?.(save() as never)).toBe(false);
  });

  it('saves the media id of an image chosen from the library', async () => {
    const cb = callbacks();
    const { view, save } = mount(ImageTool, {}, cb);
    await userEvent.click(view.getByRole('button', { name: 'Chọn từ thư viện' }));
    await waitFor(() => {
      expect(view.getByRole('img')).toHaveAttribute('src', 'https://cdn/a.webp');
    });
    expect(save()).toEqual({
      file: { mediaId: 'm-1', url: 'https://cdn/a.webp', width: 800, height: 600 },
      caption: '',
      ...FLAGS,
    });
  });

  it('keeps the current image when the library picker is closed', async () => {
    const cb = callbacks({ pickFromLibrary: vi.fn(() => Promise.resolve(null)) });
    const file = { mediaId: 'm-9', url: 'https://cdn/b.webp', width: 10, height: 10 };
    const { view, save } = mount(ImageTool, { file, caption: '', ...FLAGS }, cb);
    await userEvent.click(view.getByRole('button', { name: 'Đổi ảnh' }));
    await userEvent.click(view.getByRole('button', { name: 'Chọn từ thư viện' }));
    await userEvent.click(view.getByRole('button', { name: 'Huỷ' }));
    expect(view.getByRole('img')).toHaveAttribute('src', 'https://cdn/b.webp');
    expect(save()).toMatchObject({ file });
  });

  it('keeps showing the current image while the choices to change it are open', async () => {
    const file = { mediaId: 'm-9', url: 'https://cdn/b.webp', width: 10, height: 10 };
    const { view, save } = mount(ImageTool, { file, caption: '', ...FLAGS }, callbacks());
    await userEvent.click(view.getByRole('button', { name: 'Đổi ảnh' }));
    expect(view.getByRole('img')).toHaveAttribute('src', 'https://cdn/b.webp');
    expect(view.getByRole('button', { name: 'Tải ảnh từ máy' })).toHaveFocus();
    expect(view.getByRole('button', { name: 'Chọn từ thư viện' })).toBeInTheDocument();
    expect(view.queryByRole('button', { name: 'Đổi ảnh' })).toBeNull();
    expect(save()).toMatchObject({ file });
    await userEvent.click(view.getByRole('button', { name: 'Huỷ' }));
    expect(view.getByRole('button', { name: 'Đổi ảnh' })).toBeInTheDocument();
  });

  it('keeps Editor.js from taking a redraw of the image area for an edit', async () => {
    const file = { mediaId: 'm-9', url: 'https://cdn/b.webp', width: 10, height: 10 };
    const { view, block } = mount(ImageTool, { file, caption: '', ...FLAGS }, callbacks());
    const img = view.getByRole('img');
    expect(img.closest('[data-mutation-free="true"]')).not.toBeNull();
    expect(view.getByLabelText('Chú thích ảnh').closest('[data-mutation-free]')).toBeNull();
    await userEvent.click(view.getByRole('button', { name: 'Đổi ảnh' }));
    expect(block.dispatchChange).not.toHaveBeenCalled();
  });

  it('rebuilds server data and keeps its flags and caption', () => {
    const data = {
      file: { mediaId: 'm-2', url: 'https://cdn/c.webp', width: 1600, height: 900 },
      caption: 'Máy <i>sạch</i>',
      withBorder: true,
      stretched: false,
      withBackground: true,
    };
    const { view, save } = mount(ImageTool, data, callbacks());
    expect(view.getByRole('img')).toHaveAttribute('src', 'https://cdn/c.webp');
    expect(view.getByRole('button', { name: 'Đổi ảnh' })).toBeInTheDocument();
    expect(save()).toEqual(data);
  });

  it('says when the image is gone from the library and offers to choose again', () => {
    const { view } = mount(
      ImageTool,
      { file: { mediaId: 'm-3', url: null }, caption: '', ...FLAGS },
      callbacks(),
    );
    expect(view.getByText('Ảnh không còn trong thư viện.')).toBeInTheDocument();
    expect(view.getByRole('button', { name: 'Chọn từ thư viện' })).toBeInTheDocument();
    expect(view.queryByRole('img')).toBeNull();
  });

  it('loads no image from a url that is not http(s) or blob', () => {
    const { view } = mount(
      ImageTool,
      {
        file: { mediaId: 'm-4', url: 'javascript:alert(1)', width: 1, height: 1 },
        caption: '',
        ...FLAGS,
      },
      callbacks(),
    );
    expect(view.getByRole('img')).not.toHaveAttribute('src');
  });

  it('disables the sources the media permissions do not allow, with a tooltip', () => {
    const { view } = mount(
      ImageTool,
      {},
      callbacks({ canUpload: () => false, canPick: () => false }),
    );
    const local = view.getByRole('button', { name: 'Tải ảnh từ máy' });
    const library = view.getByRole('button', { name: 'Chọn từ thư viện' });
    expect(local).toBeDisabled();
    expect(local).toHaveAttribute('title', 'Bạn không có quyền tải ảnh lên');
    expect(library).toBeDisabled();
    expect(library).toHaveAttribute('title', 'Bạn không có quyền xem thư viện ảnh');
  });

  it('enables both sources when allowed', () => {
    const { view } = mount(ImageTool, {}, callbacks());
    for (const name of ['Tải ảnh từ máy', 'Dán ảnh', 'Chọn từ thư viện']) {
      const el = view.getByRole('button', { name });
      expect(el).toBeEnabled();
      expect(el).not.toHaveAttribute('title');
    }
  });

  it('shows no buttons when read-only', () => {
    const data = {
      file: { mediaId: 'm-2', url: 'https://cdn/c.webp', width: 1, height: 1 },
      caption: '',
      ...FLAGS,
    };
    const { view } = mount(ImageTool, data, callbacks(), true);
    expect(view.queryByRole('button')).toBeNull();
  });
});

describe('tools inside Editor.js', () => {
  it('round-trips every block type without escaping raw text fields', async () => {
    const doc: EditorDoc = {
      blocks: [
        { id: 'p1', type: 'paragraph', data: { text: 'Mở <b>đầu</b>' } },
        { id: 'h1', type: 'header', data: { text: 'Tiêu đề', level: 3 } },
        {
          id: 'l1',
          type: 'list',
          data: { style: 'unordered', items: [{ content: 'Một', meta: {}, items: [] }] },
        },
        { id: 'c1', type: 'code', data: { code: 'if (a < b && c) {}', language: 'javascript' } },
        { id: 't1', type: 'table', data: { withHeadings: false, content: [['a', 'b']] } },
        {
          id: 'k1',
          type: 'callout',
          data: { variant: 'danger', title: 'A & <b>', message: 'Cẩn <i>thận</i>' },
        },
        { id: 'q1', type: 'quote', data: { text: 'Trích', caption: 'Ai đó' } },
        {
          id: 'i1',
          type: 'image',
          data: {
            file: { mediaId: 'm-1', url: 'https://cdn/a.webp', width: 8, height: 6 },
            caption: '',
            withBorder: false,
            stretched: false,
            withBackground: false,
          },
        },
        {
          id: 'e1',
          type: 'embed',
          data: {
            service: 'youtube',
            source: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1',
            caption: '',
          },
        },
        { id: 'd1', type: 'delimiter', data: {} },
      ],
    };
    const holder = document.createElement('div');
    document.body.append(holder);
    const editor = new EditorJS(
      createEditorConfig({
        holder,
        data: doc,
        readOnly: false,
        callbacks: {
          pickFromLibrary: () => Promise.resolve(null),
          addLocalImage: () => 'x',
          editImage: () => Promise.resolve(null),
          fetchRemoteImage: () => Promise.resolve('x'),
          canUpload: () => true,
          canPick: () => true,
        },
        onChange: () => undefined,
      }),
    );
    await editor.isReady;
    const saved = await editor.save();
    const byId = new Map(saved.blocks.map((b) => [b.id, b.data as unknown]));
    expect(saved.blocks.map((b) => b.type)).toEqual(doc.blocks.map((b) => b.type));
    expect(byId.get('c1')).toEqual({ code: 'if (a < b && c) {}', language: 'javascript' });
    expect(byId.get('k1')).toEqual({
      variant: 'danger',
      title: 'A & <b>',
      message: 'Cẩn <i>thận</i>',
    });
    expect(byId.get('e1')).toEqual({
      service: 'youtube',
      source: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1',
      caption: '',
    });
    expect(byId.get('i1')).toEqual(doc.blocks[7]?.data);
    editor.destroy();
  });

  it('turns a pasted article into text blocks and image blocks, in order', async () => {
    // Editor.js places the caret after a paste; jsdom's Range cannot measure.
    const proto = Range.prototype as { getBoundingClientRect?: (() => DOMRect) | undefined };
    const measure = proto.getBoundingClientRect;
    proto.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
    onTestFinished(() => {
      proto.getBoundingClientRect = measure;
    });
    const fetched = new File(['r'], 'hoa.png', { type: 'image/png' });
    const cb: ImageCallbacks = {
      pickFromLibrary: () => Promise.resolve(null),
      addLocalImage: (file) => ({ key: 'k1', file, previewUrl: 'blob:http://localhost/k1' }),
      editImage: vi.fn((file: File) =>
        Promise.resolve<EditedImage | string | null>({ file, folder: null }),
      ),
      fetchRemoteImage: vi.fn(() => Promise.resolve<File | string | null>(fetched)),
      canUpload: () => true,
      canPick: () => true,
    };
    const holder = document.createElement('div');
    document.body.append(holder);
    const editor = new EditorJS(
      createEditorConfig({
        holder,
        data: { blocks: [] },
        readOnly: false,
        callbacks: cb,
        onChange: () => undefined,
      }),
    );
    await editor.isReady;
    const html =
      '<meta charset="utf-8"><h2>Mở đầu</h2><p>Đoạn một <b>đậm</b></p>' +
      '<figure><img src="https://cdn.example.com/hoa.jpg" alt="Hoa" width="800" onerror="x()"></figure>' +
      '<p>Đoạn hai</p>';
    const data = {
      types: ['text/html', 'text/plain'],
      getData: (type: string) =>
        type === 'text/html' ? html : type === 'text/plain' ? 'Mở đầu Đoạn một đậm Đoạn hai' : '',
    };
    const target = holder.querySelector<HTMLElement>('.ce-paragraph');
    if (!target) throw new Error('no paragraph block');
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    target.dispatchEvent(event);

    await waitFor(() => {
      expect(cb.editImage).toHaveBeenCalledWith(fetched);
    });
    expect(cb.fetchRemoteImage).toHaveBeenCalledWith(
      'https://cdn.example.com/hoa.jpg',
      expect.anything(),
    );
    await waitFor(async () => {
      const saved = await editor.save();
      expect(saved.blocks.map((b) => b.type)).toEqual([
        'header',
        'paragraph',
        'image',
        'paragraph',
      ]);
    });
    const saved = await editor.save();
    expect(saved.blocks[1]?.data).toEqual({ text: 'Đoạn một <b>đậm</b>' });
    expect(saved.blocks[2]?.data).toMatchObject({
      file: { mediaId: 'local:k1', url: 'blob:http://localhost/k1' },
    });
    editor.destroy();
  });
});
