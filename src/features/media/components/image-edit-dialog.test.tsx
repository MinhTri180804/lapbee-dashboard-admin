import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { http as mock, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLDER, foldersFixture } from '@/test/fixtures/media';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { useImageEditor } from '../hooks/use-image-editor';
import type { EditedImage } from '../model/upload-folder';
import { COVER_ASPECT, FREE_ASPECT, PORTRAIT_ASPECT, type CropAspect } from '../model/image-edit';
import { ImageEditDialog } from './ImageEditDialog';

const jpg = () => new File(['x'], 'anh.jpg', { type: 'image/jpeg' });

const BASE = 'http://localhost/admin/v1';

function render(ui: React.ReactElement, permissions: string[] = []) {
  return renderWithProviders(ui, { session: { permissions } });
}

function renderDialog(aspect: CropAspect, file = jpg(), permissions: string[] = []) {
  const onDone = vi.fn();
  const onCancel = vi.fn();
  render(
    <ImageEditDialog
      file={file}
      src="blob:fake"
      aspect={aspect}
      defaultFolder="Thành viên"
      onDone={onDone}
      onCancel={onCancel}
    />,
    permissions,
  );
  return { onDone, onCancel, file };
}

beforeEach(() => {
  server.use(mock.get(`${BASE}/media/folders`, () => HttpResponse.json(foldersFixture)));
});

describe('ImageEditDialog', () => {
  it('locks the aspect: no aspect choices, the cropper gets 16:9', () => {
    renderDialog(COVER_ASPECT);
    expect(screen.getByRole('dialog', { name: 'Chỉnh ảnh' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Tự do' })).not.toBeInTheDocument();
    expect(screen.getByTestId('cropper')).toHaveAttribute('data-aspect', String(16 / 9));
  });

  it('offers the free choices with Tự do checked, and switches the frame', async () => {
    const user = userEvent.setup();
    renderDialog(FREE_ASPECT);
    for (const n of ['Tự do', '16:9', '4:3', '1:1', '4:5']) {
      expect(screen.getByRole('radio', { name: n })).toBeInTheDocument();
    }
    expect(screen.getByRole('radio', { name: 'Tự do' })).toBeChecked();
    // Free keeps the image's own ratio (the fake image is 1600 × 900).
    expect(screen.getByTestId('cropper')).toHaveAttribute('data-aspect', String(1600 / 900));
    await user.click(screen.getByRole('radio', { name: '1:1' }));
    expect(screen.getByTestId('cropper')).toHaveAttribute('data-aspect', '1');
    expect(screen.getByText('Kết quả: 900 × 900 px')).toBeInTheDocument();
  });

  it('disables sizes above the crop and shows the result size', async () => {
    const user = userEvent.setup();
    renderDialog(COVER_ASPECT);
    expect(screen.getByRole('radio', { name: 'Lớn · 1920' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Vừa · 1280' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: 'Giữ gốc' })).toBeChecked();
    expect(screen.getByText('Kết quả: 1600 × 900 px')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Nhỏ · 800' }));
    expect(screen.getByText('Kết quả: 800 × 450 px')).toBeInTheDocument();
  });

  it('has a labelled zoom slider', () => {
    renderDialog(PORTRAIT_ASPECT);
    const zoom = screen.getByRole('slider', { name: 'Thu phóng' });
    expect(zoom).toHaveAttribute('min', '1');
    expect(zoom).toHaveAttribute('max', '3');
  });

  it('returns a new file of the same type on Dùng ảnh này', async () => {
    const user = userEvent.setup();
    const { onDone, file } = renderDialog(PORTRAIT_ASPECT);
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    const out = onDone.mock.calls[0]?.[0] as File;
    expect(out).not.toBe(file);
    expect(out).toMatchObject({ name: 'anh.jpg', type: 'image/jpeg' });
  });

  it('returns the original file when nothing changed', async () => {
    const user = userEvent.setup();
    const { onDone, file } = renderDialog(FREE_ASPECT);
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(onDone.mock.calls[0]?.[0]).toBe(file);
  });

  it('returns the original file for a locked frame the image already fits', async () => {
    // The fake image is 1600 × 900: the 16:9 frame covers all of it at Giữ gốc.
    const user = userEvent.setup();
    const { onDone, file } = renderDialog(COVER_ASPECT);
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(onDone.mock.calls[0]?.[0]).toBe(file);
  });

  it('tells the user when the image cannot be read', () => {
    const { onDone } = renderDialog(COVER_ASPECT);
    fireEvent.error(screen.getByTestId('crop-media'));
    expect(screen.getByRole('alert')).toHaveTextContent('Không đọc được ảnh này.');
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows an error and stays open when the export fails', async () => {
    const user = userEvent.setup();
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('bad'));
    const { onDone } = renderDialog(COVER_ASPECT);
    await user.click(screen.getByRole('radio', { name: 'Vừa · 1280' }));
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không xử lý được ảnh này.');
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Huỷ calls onCancel, never onDone', async () => {
    const user = userEvent.setup();
    const { onDone, onCancel } = renderDialog(COVER_ASPECT);
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  describe('Lưu vào', () => {
    it('shows the default folder, without a change button lacking media.read', () => {
      renderDialog(FREE_ASPECT);
      expect(screen.getByText('Lưu vào: Thành viên (mặc định)')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Đổi thư mục' })).not.toBeInTheDocument();
    });

    it('keeps the default when nothing is chosen', async () => {
      const user = userEvent.setup();
      const { onDone, file } = renderDialog(FREE_ASPECT, jpg(), ['media.read']);
      await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
      expect(onDone).toHaveBeenCalledWith(file, null);
    });

    it('chooses another existing folder, and goes back to the default', async () => {
      const user = userEvent.setup();
      const { onDone, file } = renderDialog(FREE_ASPECT, jpg(), ['media.read']);
      await user.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
      const chooser = await screen.findByRole('dialog', { name: 'Chọn thư mục lưu' });
      expect(within(chooser).queryByText('Gốc thư viện')).not.toBeInTheDocument();
      await user.click(await within(chooser).findByRole('radio', { name: /^2024/ }));
      await user.click(within(chooser).getByRole('button', { name: 'Chọn' }));
      expect(screen.getByText('Lưu vào: Hành trình / 2024')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Dùng thư mục mặc định' }));
      expect(screen.getByText('Lưu vào: Thành viên (mặc định)')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
      const again = await screen.findByRole('dialog', { name: 'Chọn thư mục lưu' });
      await user.click(await within(again).findByRole('radio', { name: /^2024/ }));
      await user.click(within(again).getByRole('button', { name: 'Chọn' }));
      await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
      expect(onDone).toHaveBeenCalledWith(file, {
        id: FOLDER.y2024,
        label: 'Hành trình / 2024',
      });
    });
  });
});

function Harness({ onResult }: { onResult: (r: EditedImage | string | null) => void }) {
  const editor = useImageEditor();
  const [n, setN] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setN(n + 1);
          void editor.edit(jpg(), FREE_ASPECT, 'Thành viên').then(onResult);
        }}
      >
        jpg
      </button>
      <button
        type="button"
        onClick={() => {
          void editor
            .edit(new File(['x'], 'a.gif', { type: 'image/gif' }), FREE_ASPECT, 'Thành viên')
            .then(onResult);
        }}
      >
        gif
      </button>
      <button
        type="button"
        onClick={() => {
          // Two edits at once, as when two images are pasted together.
          for (const name of ['a.jpg', 'b.jpg']) {
            void editor
              .edit(new File(['x'], name, { type: 'image/jpeg' }), FREE_ASPECT, 'Thành viên')
              .then(onResult);
          }
        }}
      >
        two
      </button>
      {editor.dialog}
    </>
  );
}

describe('useImageEditor', () => {
  it('keeps its preview url alive under StrictMode and revokes it on close', async () => {
    let n = 0;
    const revoked: string[] = [];
    const create = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:t-${String(++n)}`);
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => {
      revoked.push(u);
    });
    try {
      const user = userEvent.setup();
      render(
        <StrictMode>
          <Harness onResult={vi.fn()} />
        </StrictMode>,
      );
      await user.click(screen.getByRole('button', { name: 'jpg' }));
      const shown = screen.getByTestId('cropper').getAttribute('data-image') ?? '';
      expect(shown).toMatch(/^blob:t-/);
      expect(revoked).not.toContain(shown);
      await user.click(screen.getByRole('button', { name: 'Huỷ' }));
      expect(revoked).toContain(shown);
    } finally {
      create.mockRestore();
      revoke.mockRestore();
    }
  });

  it('rejects an unsupported type without opening the dialog', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'gif' }));
    expect(onResult).toHaveBeenCalledWith('Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.');
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('resolves null on cancel and closes the dialog', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'jpg' }));
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(onResult).toHaveBeenCalledWith(null);
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('resolves the chosen file on done', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'jpg' }));
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(onResult).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: 'anh.jpg' }) as unknown,
      folder: null,
    });
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('queues a second edit until the first ends', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'two' }));
    expect(screen.getAllByRole('dialog', { name: 'Chỉnh ảnh' })).toHaveLength(1);
    expect(onResult).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    expect(onResult).toHaveBeenNthCalledWith(1, {
      file: expect.objectContaining({ name: 'a.jpg' }) as unknown,
      folder: null,
    });
    // The second one opens in turn.
    expect(await screen.findByRole('dialog', { name: 'Chỉnh ảnh' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(onResult).toHaveBeenNthCalledWith(2, null);
    expect(screen.queryByRole('dialog', { name: 'Chỉnh ảnh' })).not.toBeInTheDocument();
  });

  it('ignores an export that finishes after its dialog was cancelled', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    let decode: (b: ImageBitmap) => void = () => undefined;
    vi.mocked(createImageBitmap).mockImplementationOnce(
      () =>
        new Promise<ImageBitmap>((r) => {
          decode = r;
        }),
    );
    render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'two' }));
    // A size change forces an export, which hangs on the decode.
    await user.click(screen.getByRole('radio', { name: 'Vừa · 1280' }));
    await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(onResult).toHaveBeenNthCalledWith(1, null);
    expect(screen.getByRole('dialog', { name: 'Chỉnh ảnh' })).toBeInTheDocument();
    // The first export now ends: it must not answer the second edit.
    await act(async () => {
      decode({ width: 1600, height: 900, close: () => undefined });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Chỉnh ảnh' })).toBeInTheDocument();
  });

  it('resolves every open or queued edit with null on unmount', async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    const { unmount } = render(<Harness onResult={onResult} />);
    await user.click(screen.getByRole('button', { name: 'two' }));
    unmount();
    await waitFor(() => {
      expect(onResult).toHaveBeenCalledTimes(2);
    });
    expect(onResult.mock.calls).toEqual([[null], [null]]);
  });
});
