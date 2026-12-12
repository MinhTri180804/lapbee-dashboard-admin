import type {
  API,
  BlockAPI,
  BlockTool,
  BlockToolConstructorOptions,
  PasteConfig,
  PasteEvent,
  ToolboxConfig,
} from '@editorjs/editorjs';
import type { EditedImage, FetchRemoteOptions, UploadFolder } from '@/features/media';
import { readClipboardImage } from '@/shared/lib/clipboard-image';
import type { LocalImage } from '../../../model/adapters';
import type { ImageData } from '../../../model/blocks';
import { localMediaId } from '../../../model/local-images';
import { PASTED_UNREACHABLE, readPastedSrc } from '../../../model/pasted-image';
import { button, fieldSanitize, type FieldSanitize, h, INLINE_SANITIZE, inlineField } from './dom';

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><rect width="16" height="14" x="4" y="5" stroke="currentColor" stroke-width="2" rx="2"/><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.5-4.5 4 4L15 13l5 5"/></svg>';

/** Preview sources an image may load: library URLs and local `blob:` previews. */
const IMAGE_SRC = /^(?:https?:|blob:)/i;

/** The four types `validateImageFile` accepts (P4b-15). */
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';

/** An image picked in `MediaPicker`. */
export type LibraryImage = { mediaId: string; url: string; width: number; height: number };

/** Supplied by the editor page (P4b-7, P4b-13). */
export type ImageToolConfig = {
  /** Opens `MediaPicker allowUpload={false}`; null when it is closed without a choice. */
  pickFromLibrary: () => Promise<LibraryImage | null>;
  /** Keeps a file from the computer until the post is saved, or the `validateImageFile` message. */
  addLocalImage: (file: File, folder: UploadFolder) => LocalImage | string;
  /**
   * Opens the image editor on a file from the computer: the edited file and the folder chosen,
   * `null` when cancelled, or an error message.
   */
  editImage: (file: File) => Promise<EditedImage | string | null>;
  /**
   * An image on another site, fetched by the server (`POST /media/fetch-remote`, nothing saved):
   * the file, the message to show, or `null` once `signal` aborted it. `onWait` counts down a
   * busy server's Retry-After.
   */
  fetchRemoteImage: (url: string, opts?: FetchRemoteOptions) => Promise<File | string | null>;
  /** `media.upload` and `media.update` (its folders); read when the choices are drawn. */
  canUpload: () => boolean;
  /** `media.read`. */
  canPick: () => boolean;
};

const NO_UPLOAD = 'Bạn không có quyền tải ảnh lên';
const NO_PICK = 'Bạn không có quyền xem thư viện ảnh';

/** A missing permission: the button stays, disabled, with the reason as its tooltip. */
function deny(el: HTMLButtonElement, allowed: boolean, reason: string): HTMLButtonElement {
  if (!allowed) {
    el.disabled = true;
    el.title = reason;
  }
  return el;
}

type Flags = Pick<ImageData, 'withBorder' | 'stretched' | 'withBackground'>;

/**
 * `image` block (P4b-7, P4b-13): a local file (kept with a `blob:` preview, uploaded on save) or a
 * library image. The style flags are kept as read; there is no UI for them.
 */
export class ImageTool implements BlockTool {
  static get toolbox(): ToolboxConfig {
    return { title: 'Image', icon: ICON };
  }

  /**
   * An image file pasted (or dropped) into the editor becomes a new image block (then `onPaste`).
   * Every image type is taken so an unsupported one gets the type message instead of nothing.
   * Each `<img>` of pasted HTML (an article copied with its pictures) becomes one too, keeping only
   * its `src`.
   */
  static get pasteConfig(): PasteConfig {
    return { files: { mimeTypes: ['image/*'] }, tags: [{ img: { src: true } }] };
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  static get sanitize(): FieldSanitize {
    return fieldSanitize({
      file: true,
      caption: INLINE_SANITIZE,
      withBorder: true,
      stretched: true,
      withBackground: true,
    });
  }

  private readonly api: API;
  private readonly block: BlockAPI;
  private readonly readOnly: boolean;
  private readonly config: ImageToolConfig;
  private readonly flags: Flags;
  private readonly initialCaption: string;
  private file: ImageData['file'] | null;
  /** Showing the two choices over an existing image ("Đổi ảnh"). */
  private changing = false;
  private error = '';
  /** "Đang lấy ảnh…" while a pasted web image is fetched; no choices meanwhile. */
  private loading = '';
  /** The web address of a pasted image that could not be fetched, shown to open it by hand. */
  private source = '';
  /** Ends a pending fetch when the block goes (deleted, or the editor torn down). */
  private readonly gone = new AbortController();
  private body: HTMLElement | null = null;
  private caption: HTMLElement | null = null;

  constructor({
    data,
    config,
    api,
    block,
    readOnly,
  }: BlockToolConstructorOptions<Partial<ImageData>, ImageToolConfig>) {
    this.api = api;
    this.block = block;
    this.readOnly = readOnly;
    if (!config) throw new Error('ImageTool needs its ImageToolConfig');
    this.config = config;
    this.file = data.file && typeof data.file.mediaId === 'string' ? data.file : null;
    this.initialCaption = typeof data.caption === 'string' ? data.caption : '';
    this.flags = {
      withBorder: data.withBorder === true,
      stretched: data.stretched === true,
      withBackground: data.withBackground === true,
    };
  }

  render(): HTMLElement {
    // Redrawing it (the choices, "Đang lấy ảnh…", an error) changes no data, so Editor.js must not
    // take it for an edit; a new image is reported by `set` through `dispatchChange`.
    this.body = h('div', { attrs: { 'data-mutation-free': 'true' } });
    this.caption = inlineField(this.initialCaption, {
      label: 'Chú thích ảnh',
      placeholder: 'Chú thích ảnh',
      readOnly: this.readOnly,
    });
    this.draw();
    return h('div', { className: 'tool' }, [this.body, this.caption]);
  }

  /** Rebuilds the image area from the current state. */
  private draw(): void {
    if (!this.body) return;
    const nodes: Node[] = [];
    const file = this.file;
    if (this.loading !== '') {
      nodes.push(h('p', { className: 'note', text: this.loading, attrs: { role: 'status' } }));
    } else if (file?.url) {
      nodes.push(this.figure(file.url, file));
    } else {
      if (file && file.url === null) {
        nodes.push(h('p', { className: 'note', text: 'Ảnh không còn trong thư viện.' }));
      }
      if (!this.readOnly) nodes.push(this.chooser());
    }
    if (this.error !== '') {
      nodes.push(h('p', { className: 'error', text: this.error, attrs: { role: 'alert' } }));
    }
    if (this.source !== '') {
      nodes.push(
        h('p', { className: 'note' }, [
          document.createTextNode('Ảnh gốc: '),
          h('a', {
            text: this.source,
            attrs: { href: this.source, target: '_blank', rel: 'noopener noreferrer' },
          }),
        ]),
      );
    }
    this.body.replaceChildren(...nodes);
  }

  /**
   * The image, and over it (not in read-only) "Đổi ảnh", shown on hover or focus; once clicked, the
   * choices take its place over the dimmed image, which stays until another one is chosen.
   */
  private figure(url: string, file: ImageData['file']): HTMLElement {
    const img = this.image(url, file);
    if (this.readOnly) return img;
    const overlay = this.changing
      ? this.chooser('picker')
      : h('div', { className: 'overlay' }, [
          button('Đổi ảnh', () => {
            this.changing = true;
            this.error = '';
            this.draw();
            this.body?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
          }),
        ]);
    const figure = h('div', { className: 'figure' }, [img, overlay]);
    if (this.changing) figure.dataset.changing = '';
    return figure;
  }

  private image(url: string, file: ImageData['file']): HTMLImageElement {
    const img = h('img', { className: 'image', attrs: { alt: 'Ảnh trong bài' } });
    if (IMAGE_SRC.test(url)) img.src = url;
    if ('width' in file && typeof file.width === 'number' && typeof file.height === 'number') {
      img.width = file.width;
      img.height = file.height;
    }
    return img;
  }

  /** `className`: `chooser` on its own, `picker` over the image being changed. */
  private chooser(className = 'chooser'): HTMLElement {
    const input = h('input', {
      attrs: { type: 'file', accept: ACCEPT, 'aria-label': 'Tệp ảnh' },
    });
    input.hidden = true;
    input.addEventListener('change', () => {
      const picked = input.files?.[0];
      input.value = '';
      if (picked) void this.useLocal(picked);
    });
    const actions = [
      deny(
        button('Tải ảnh từ máy', () => {
          input.click();
        }),
        this.config.canUpload(),
        NO_UPLOAD,
      ),
      deny(
        button('Dán ảnh', () => {
          void this.useClipboard();
        }),
        this.config.canUpload(),
        NO_UPLOAD,
      ),
      deny(
        button('Chọn từ thư viện', () => {
          void this.useLibrary();
        }),
        this.config.canPick(),
        NO_PICK,
      ),
    ];
    if (this.changing) {
      actions.push(
        button(
          'Huỷ',
          () => {
            this.changing = false;
            this.error = '';
            this.source = '';
            this.draw();
          },
          'ghost',
        ),
      );
    }
    return h('div', { className }, [...actions, input]);
  }

  /**
   * A pasted image file, or an `<img>` of pasted HTML: through the image editor like "Tải ảnh từ
   * máy", so the admin reviews (or crops) every image an article brings in.
   */
  onPaste(event: PasteEvent): void {
    if (event.type !== 'file' && event.type !== 'tag') return;
    if (!this.config.canUpload()) {
      this.error = NO_UPLOAD;
      this.draw();
      return;
    }
    if (event.type === 'file') {
      const { file } = (event as CustomEvent<{ file: File }>).detail;
      void this.useLocal(file, true);
      return;
    }
    const { data } = (event as CustomEvent<{ data: HTMLElement }>).detail;
    void this.usePastedSrc(data.getAttribute('src'));
  }

  /** The `src` of a pasted `<img>`: read here (`data:`) or fetched by the server (a web image). */
  private async usePastedSrc(src: string | null): Promise<void> {
    const source = readPastedSrc(src);
    if (source.kind === 'unreachable') {
      this.error = PASTED_UNREACHABLE;
      this.draw();
      return;
    }
    if (source.kind === 'file') {
      await this.useLocal(source.file, true);
      return;
    }
    const fetching = `Đang lấy ảnh từ ${new URL(source.url).host}…`;
    this.loading = fetching;
    this.draw();
    const fetched = await this.config.fetchRemoteImage(source.url, {
      signal: this.gone.signal,
      onWait: (seconds) => {
        this.loading =
          seconds > 0 ? `Máy chủ đang bận, thử lại sau ${String(seconds)} giây…` : fetching;
        this.draw();
      },
    });
    if (fetched === null || this.gone.signal.aborted) return;
    this.loading = '';
    if (typeof fetched === 'string') {
      this.error = fetched;
      this.source = source.url;
      this.draw();
      return;
    }
    this.draw();
    await this.useLocal(fetched, true);
  }

  /** "Dán ảnh": the clipboard's image, through the image editor like "Tải ảnh từ máy". */
  private async useClipboard(): Promise<void> {
    const picked = await readClipboardImage();
    if (typeof picked === 'string') {
      this.error = picked;
      this.draw();
      return;
    }
    await this.useLocal(picked);
  }

  /** `pasted`: the block exists only for this file, so a cancelled edit removes it. */
  private async useLocal(picked: File, pasted = false): Promise<void> {
    const edited = await this.config.editImage(picked);
    if (edited === null) {
      if (pasted) this.removeSelf();
      return;
    }
    const result =
      typeof edited === 'string' ? edited : this.config.addLocalImage(edited.file, edited.folder);
    if (typeof result === 'string') {
      this.error = result;
      this.draw();
      return;
    }
    this.set({ mediaId: localMediaId(result.key), url: result.previewUrl });
  }

  /**
   * Removes this block. Editor.js answers `undefined` for a block that is already gone (a re-render
   * or teardown while the editor was open), and `delete(undefined)` would remove the current block.
   */
  private removeSelf(): void {
    if (!this.body?.isConnected) return;
    const index = this.api.blocks.getBlockIndex(this.block.id) as number | undefined;
    if (typeof index === 'number') this.api.blocks.delete(index);
  }

  private async useLibrary(): Promise<void> {
    const picked = await this.config.pickFromLibrary();
    if (!picked) return;
    const { mediaId, url, width, height } = picked;
    this.set({ mediaId, url, width, height });
  }

  private set(file: ImageData['file']): void {
    this.file = file;
    this.changing = false;
    this.error = '';
    this.source = '';
    this.draw();
    this.block.dispatchChange();
  }

  /** Editor.js calls it when the block is removed or the editor is destroyed. */
  destroy(): void {
    this.gone.abort();
  }

  /** `file` is null until an image is chosen; `validate` then drops the block. */
  save(): Omit<ImageData, 'file'> & { file: ImageData['file'] | null } {
    return {
      file: this.file,
      caption: this.caption?.innerHTML ?? this.initialCaption,
      ...this.flags,
    };
  }

  validate(data: { file: ImageData['file'] | null }): boolean {
    return data.file !== null;
  }
}
