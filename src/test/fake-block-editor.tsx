/**
 * Test double of `BlockEditor` for the editor page tests (`vi.mock` it with this module). It
 * renders buttons that edit the doc the way Editor.js reports edits, and records what it saw.
 */
import { useImperativeHandle, useRef, useState } from 'react';
/* eslint-disable no-restricted-imports -- a stand-in for a module inside the posts feature */
import type { BlockEditorProps } from '@/features/posts/components/editor/BlockEditor';
import type { Block, EditorDoc } from '@/features/posts/model/blocks';
import { localMediaId } from '@/features/posts/model/local-images';
/* eslint-enable no-restricted-imports */

/** What the fake editor saw: its props, every `render` call and every focused block. */
export const fake = {
  initial: [] as unknown[],
  readOnly: [] as boolean[],
  renders: [] as unknown[],
  focused: [] as string[],
};

export function resetFake(): void {
  fake.initial.length = 0;
  fake.readOnly.length = 0;
  fake.renders.length = 0;
  fake.focused.length = 0;
}

/**
 * Editor.js saves a doc a little differently from the one it loaded (task 3 review): the fake
 * marks every block it saves, so a page that compared with the loaded doc would look dirty.
 */
export function normalise(doc: EditorDoc): EditorDoc {
  return {
    time: 1,
    version: '2.31.0',
    blocks: doc.blocks.map((b) => ({ ...b, data: { ...b.data, saved: true } }) as unknown as Block),
  };
}

let files = 0;

export function BlockEditor({
  initial,
  readOnly,
  onChange,
  onTouched,
  onSettled,
  addLocalImage,
  canUpload,
  canPick,
  ref,
}: BlockEditorProps) {
  const [doc, setShownDoc] = useState(initial);
  // Refs as well: like Editor.js, a `flush` right after `render` sees the rendered doc.
  const docRef = useRef(initial);
  const lastRef = useRef<string | null>(null);
  lastRef.current ??= JSON.stringify(normalise(initial).blocks);
  const setDoc = (next: EditorDoc) => {
    docRef.current = next;
    setShownDoc(next);
  };
  const setLast = (blocks: string) => {
    lastRef.current = blocks;
  };
  fake.readOnly.push(readOnly);
  if (fake.initial.at(-1) !== initial) fake.initial.push(initial);
  useImperativeHandle(ref, () => ({
    render(next) {
      fake.renders.push(next);
      setDoc(next);
      setLast(JSON.stringify(normalise(next).blocks));
      return Promise.resolve();
    },
    flush() {
      if (readOnly) return Promise.resolve(null);
      const saved = normalise(docRef.current);
      const blocks = JSON.stringify(saved.blocks);
      if (blocks !== lastRef.current) {
        setLast(blocks);
        onChange(saved, { settled: true });
      }
      return Promise.resolve(saved);
    },
    focusBlock: (blockId: string) => {
      fake.focused.push(blockId);
    },
  }));
  /** An edit as Editor.js reports it: touched at once, then the saved doc. */
  const edit = (blocks: Block[]) => {
    onTouched?.();
    const next = { ...doc, blocks };
    setDoc(next);
    const saved = normalise(next);
    setLast(JSON.stringify(saved.blocks));
    onChange(saved, { settled: true });
  };
  return (
    <div
      data-testid="block-editor"
      data-readonly={String(readOnly)}
      data-can-upload={String(canUpload)}
      data-can-pick={String(canPick)}
    >
      <output aria-label="Khối trong editor">{doc.blocks.map((b) => b.id).join(',')}</output>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          edit([
            ...doc.blocks,
            { id: `n${String(doc.blocks.length)}`, type: 'paragraph', data: { text: 'Mới' } },
          ]);
        }}
      >
        Thêm khối (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          // The image tool's "Tải ảnh từ máy": kept local until the post is saved.
          files += 1;
          const file = new File(['x'], `anh-${String(files)}.png`, { type: 'image/png' });
          const image = addLocalImage(file, null);
          if (typeof image === 'string') return;
          edit([
            ...doc.blocks,
            {
              id: `img${String(doc.blocks.length)}`,
              type: 'image',
              data: {
                file: { mediaId: localMediaId(image.key), url: image.previewUrl },
                caption: '',
                withBorder: false,
                stretched: false,
                withBackground: false,
              },
            },
          ]);
        }}
      >
        Thêm ảnh từ máy (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          // A local image whose file the page no longer holds (a bug the save must survive).
          edit([
            ...doc.blocks,
            {
              id: `lost${String(doc.blocks.length)}`,
              type: 'image',
              data: {
                file: { mediaId: localMediaId('khong-co'), url: 'blob:preview-lost' },
                caption: '',
                withBorder: false,
                stretched: false,
                withBackground: false,
              },
            },
          ]);
        }}
      >
        Thêm ảnh mất tệp (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          // Typed and deleted within the debounce: the saved doc did not change. The test settles
          // it with "Lưu tự động xong (giả)", so no real timer races its assertions.
          onTouched?.();
        }}
      >
        Gõ rồi xoá (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          // A save that started before a newer edit: its doc is not the last word.
          onTouched?.();
          onChange(normalise(doc), { settled: false });
        }}
      >
        Gõ trong lúc lưu (giả)
      </button>
      <button
        type="button"
        onClick={() => {
          onSettled?.();
        }}
      >
        Lưu tự động xong (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          edit(doc.blocks.slice(0, -1));
        }}
      >
        Bỏ khối cuối (giả)
      </button>
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          edit(
            doc.blocks.map((b, i) =>
              i === 0 ? ({ ...b, data: { ...b.data, text: 'Đã sửa' } } as Block) : b,
            ),
          );
        }}
      >
        Sửa khối đầu (giả)
      </button>
    </div>
  );
}
