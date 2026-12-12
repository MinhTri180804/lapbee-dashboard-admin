/**
 * React bridge for Editor.js. The editor is created once per mount (in an effect, in its own child
 * element so a StrictMode remount never shows two) and destroyed on unmount. Lazy-load this module:
 * it pulls in Editor.js and its tools.
 */
import EditorJS, { type BlockMutationEvent } from '@editorjs/editorjs';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { EditorDoc } from '../../model/blocks';
import { createEditorConfig, toEditorDoc, type ImageCallbacks } from './editor-config';
import { installPasteGuard } from './paste-guard';
import './editor-theme.css';

export type { ImageCallbacks, LibraryImage } from './editor-config';

export type BlockEditorHandle = {
  /**
   * Replaces the content (after a conflict rebase). Drops a pending debounced save and never calls
   * `onChange` for the rendered doc.
   */
  render(doc: EditorDoc): Promise<void>;
  /**
   * Saves now instead of waiting for the debounce (before saving the post or leaving): calls
   * `onChange` if the doc changed since the last call and returns it; null when the editor is not
   * ready, read-only or gone.
   */
  flush(): Promise<EditorDoc | null>;
  /** Puts the caret in the block with this id and scrolls to it (P4b-9). */
  focusBlock(blockId: string): void;
};

export type BlockEditorProps = Pick<
  ImageCallbacks,
  'pickFromLibrary' | 'addLocalImage' | 'editImage' | 'fetchRemoteImage'
> & {
  /** The image block's "Tải ảnh từ máy" (`media.upload` and `media.update`). */
  canUpload: boolean;
  /** The image block's "Chọn từ thư viện" (`media.read`). */
  canPick: boolean;
  /** Read once, when the editor is created; later docs go through `render`. */
  initial: EditorDoc;
  readOnly: boolean;
  /**
   * The saved doc, 300 ms after the last change; never called for an unchanged doc. `settled` is
   * false when another edit came in while it was being saved (its own save follows).
   */
  onChange: (doc: EditorDoc, info: { settled: boolean }) => void;
  /** Called as soon as Editor.js reports an edit, before the debounced `onChange`. */
  onTouched?: () => void;
  /**
   * The doc saved after an edit equals the last one reported (typed then deleted, a no-op
   * change) and no newer edit came in meanwhile: `onChange` is not called, so a pending
   * `onTouched` ends here.
   */
  onSettled?: () => void;
  ref?: Ref<BlockEditorHandle>;
};

const DEBOUNCE_MS = 300;

type Instance = {
  editor: EditorJS;
  ready: Promise<boolean>;
  /** Applies the latest `readOnly` once ready; calls are queued. */
  syncReadOnly(): Promise<void>;
  flush(): Promise<EditorDoc | null>;
  render(doc: EditorDoc): Promise<void>;
};

/** JSON with sorted object keys, to compare docs whatever key order Editor.js used. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  );
}

/**
 * Editor.js batches change events (400 ms), so a batch can arrive after `render` replaced the
 * blocks it is about: those blocks are no longer in the page.
 */
function isStale(events: BlockMutationEvent | BlockMutationEvent[]): boolean {
  const list = Array.isArray(events) ? events : [events];
  return list.every((e) => e.type !== 'block-removed' && !e.detail.target.holder.isConnected);
}

export function BlockEditor({
  initial,
  readOnly,
  onChange,
  onTouched,
  onSettled,
  pickFromLibrary,
  addLocalImage,
  editImage,
  fetchRemoteImage,
  canUpload,
  canPick,
  ref,
}: BlockEditorProps) {
  const holderRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<Instance | null>(null);
  const latest = useRef({
    initial,
    readOnly,
    onChange,
    onTouched,
    onSettled,
    pickFromLibrary,
    addLocalImage,
    editImage,
    fetchRemoteImage,
    canUpload,
    canPick,
  });
  useEffect(() => {
    latest.current = {
      initial,
      readOnly,
      onChange,
      onTouched,
      onSettled,
      pickFromLibrary,
      addLocalImage,
      editImage,
      fetchRemoteImage,
      canUpload,
      canPick,
    };
  });

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const mount = document.createElement('div');
    holder.append(mount);
    // Office apps copy a picture next to text: keep the text (see paste-guard).
    const removePasteGuard = installPasteGuard(mount);
    let disposed = false;
    let rendering = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Blocks of the last doc given to `onChange` (or loaded): equal saves are not reported. */
    let lastBlocks: string | null = null;
    /** Edits reported so far: a save that started before the latest one does not settle it. */
    let touches = 0;

    const save = async (): Promise<EditorDoc | null> => {
      if (disposed || rendering || editor.readOnly.isEnabled) return null;
      try {
        return toEditorDoc(await editor.save());
      } catch {
        return null;
      }
    };
    const emit = async (): Promise<EditorDoc | null> => {
      const at = touches;
      const doc = await save();
      if (!doc || disposed || rendering) return null;
      const blocks = stableJson(doc.blocks);
      const settled = touches === at;
      if (blocks !== lastBlocks) {
        lastBlocks = blocks;
        latest.current.onChange(doc, { settled });
      } else if (settled) {
        latest.current.onSettled?.();
      }
      return doc;
    };
    /** Takes the current content as the reference `onChange` compares with. */
    const takeBaseline = async () => {
      const doc = await save();
      if (doc) lastBlocks = stableJson(doc.blocks);
    };

    const editor: EditorJS = new EditorJS(
      createEditorConfig({
        holder: mount,
        data: latest.current.initial,
        readOnly: latest.current.readOnly,
        callbacks: {
          pickFromLibrary: () => latest.current.pickFromLibrary(),
          addLocalImage: (file, folder) => latest.current.addLocalImage(file, folder),
          editImage: (file) => latest.current.editImage(file),
          fetchRemoteImage: (url, opts) => latest.current.fetchRemoteImage(url, opts),
          canUpload: () => latest.current.canUpload,
          canPick: () => latest.current.canPick,
        },
        onChange: (_api, events) => {
          if (disposed || rendering || isStale(events)) return;
          touches += 1;
          latest.current.onTouched?.();
          clearTimeout(timer);
          timer = setTimeout(() => {
            void emit();
          }, DEBOUNCE_MS);
        },
      }),
    );
    // False when this instance was unmounted before it got ready (StrictMode's first mount).
    const ready = editor.isReady.then(
      async () => {
        if (disposed) return false;
        await takeBaseline();
        return !disposed;
      },
      () => false,
    );
    let queue = Promise.resolve();
    const syncReadOnly = () => {
      queue = queue
        .then(async () => {
          if (!(await ready) || disposed) return;
          const wanted = latest.current.readOnly;
          if (editor.readOnly.isEnabled !== wanted) await editor.readOnly.toggle(wanted);
          // Saving is refused while read-only, so the baseline may still be missing.
          if (!wanted && lastBlocks === null) await takeBaseline();
        })
        .catch(() => undefined);
      return queue;
    };

    instanceRef.current = {
      editor,
      ready,
      syncReadOnly,
      async flush() {
        if (!(await ready)) return null;
        clearTimeout(timer);
        return emit();
      },
      async render(doc) {
        if (!(await ready) || disposed) return;
        await syncReadOnly();
        clearTimeout(timer);
        rendering = true;
        try {
          await editor.render(doc);
        } finally {
          rendering = false;
        }
        clearTimeout(timer);
        lastBlocks = null;
        await takeBaseline();
      },
    };

    return () => {
      disposed = true;
      clearTimeout(timer);
      if (instanceRef.current?.editor === editor) instanceRef.current = null;
      removePasteGuard();
      mount.remove();
      // Destroyed once ready; also when initialisation failed, to drop what it built.
      const destroy = () => {
        try {
          editor.destroy();
        } catch {
          // Nothing left to clean up.
        }
      };
      editor.isReady.then(destroy, destroy);
    };
  }, []);

  useEffect(() => {
    void instanceRef.current?.syncReadOnly();
  }, [readOnly]);

  useImperativeHandle(
    ref,
    () => ({
      async render(doc) {
        await instanceRef.current?.render(doc);
      },
      async flush() {
        return (await instanceRef.current?.flush()) ?? null;
      },
      focusBlock(blockId) {
        const editor = instanceRef.current?.editor;
        const block = editor?.blocks.getById(blockId);
        if (!editor || !block) return;
        editor.caret.setToBlock(editor.blocks.getBlockIndex(blockId), 'start');
        block.holder.scrollIntoView({ block: 'center' });
      },
    }),
    [],
  );

  return <div ref={holderRef} />;
}
