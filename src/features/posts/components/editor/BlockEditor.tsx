/**
 * React bridge for Editor.js. The editor is created once per mount (in an effect, in its own child
 * element so a StrictMode remount never shows two) and destroyed on unmount. Lazy-load this module:
 * it pulls in Editor.js and its tools.
 */
import EditorJS from '@editorjs/editorjs';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { EditorDoc } from '../../model/blocks';
import { createEditorConfig, toEditorDoc, type ImageCallbacks } from './editor-config';

export type { ImageCallbacks, LibraryImage } from './editor-config';

export type BlockEditorHandle = {
  /** Replaces the content (after a conflict rebase); does not call `onChange`. */
  render(doc: EditorDoc): Promise<void>;
  /** Puts the caret in block `index` and scrolls to it (P4b-9). */
  focusBlock(index: number): void;
};

export type BlockEditorProps = ImageCallbacks & {
  /** Read once, when the editor is created; later docs go through `render`. */
  initial: EditorDoc;
  readOnly: boolean;
  /** The saved doc, 300 ms after the last change. */
  onChange: (doc: EditorDoc) => void;
  ref?: Ref<BlockEditorHandle>;
};

const DEBOUNCE_MS = 300;

type Instance = {
  editor: EditorJS;
  ready: Promise<boolean>;
  /** Applies the latest `readOnly` once ready; calls are queued. */
  syncReadOnly(): Promise<void>;
};

export function BlockEditor({
  initial,
  readOnly,
  onChange,
  pickFromLibrary,
  addLocalImage,
  ref,
}: BlockEditorProps) {
  const holderRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<Instance | null>(null);
  const latest = useRef({ initial, readOnly, onChange, pickFromLibrary, addLocalImage });
  useEffect(() => {
    latest.current = { initial, readOnly, onChange, pickFromLibrary, addLocalImage };
  });

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;
    const mount = document.createElement('div');
    holder.append(mount);
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const editor: EditorJS = new EditorJS(
      createEditorConfig({
        holder: mount,
        data: latest.current.initial,
        readOnly: latest.current.readOnly,
        callbacks: {
          pickFromLibrary: () => latest.current.pickFromLibrary(),
          addLocalImage: (file) => latest.current.addLocalImage(file),
        },
        onChange: () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            if (disposed || editor.readOnly.isEnabled) return;
            editor
              .save()
              .then((output) => {
                if (!disposed) latest.current.onChange(toEditorDoc(output));
              })
              .catch(() => undefined);
          }, DEBOUNCE_MS);
        },
      }),
    );
    // False when this instance was unmounted before it got ready (StrictMode's first mount).
    const ready = editor.isReady.then(
      () => !disposed,
      () => false,
    );
    let queue = Promise.resolve();
    const syncReadOnly = () => {
      queue = queue
        .then(async () => {
          if (!(await ready) || disposed) return;
          const wanted = latest.current.readOnly;
          if (editor.readOnly.isEnabled !== wanted) await editor.readOnly.toggle(wanted);
        })
        .catch(() => undefined);
      return queue;
    };
    instanceRef.current = { editor, ready, syncReadOnly };

    return () => {
      disposed = true;
      clearTimeout(timer);
      if (instanceRef.current?.editor === editor) instanceRef.current = null;
      mount.remove();
      editor.isReady.then(
        () => {
          editor.destroy();
        },
        () => undefined,
      );
    };
  }, []);

  useEffect(() => {
    void instanceRef.current?.syncReadOnly();
  }, [readOnly]);

  useImperativeHandle(
    ref,
    () => ({
      async render(doc) {
        const instance = instanceRef.current;
        if (!instance || !(await instance.ready)) return;
        await instance.syncReadOnly();
        await instance.editor.render(doc);
      },
      focusBlock(index) {
        const editor = instanceRef.current?.editor;
        if (!editor) return;
        editor.caret.setToBlock(index, 'start');
        editor.blocks.getBlockByIndex(index)?.holder.scrollIntoView({ block: 'center' });
      },
    }),
    [],
  );

  return <div ref={holderRef} />;
}
