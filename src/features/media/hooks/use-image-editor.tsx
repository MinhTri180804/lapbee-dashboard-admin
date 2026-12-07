import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ImageEditDialog } from '../components/ImageEditDialog';
import type { CropAspect } from '../model/image-edit';
import { validateImageType } from '../model/validate-image-file';

type Request = { file: File; aspect: CropAspect; resolve: (f: File | null) => void };
type Job = { key: number; file: File; src: string; aspect: CropAspect };

export type ImageEditor = {
  /**
   * Opens the editor on `file`, or queues it behind the one open (several images pasted at once).
   * Resolves with the edited file (the original when nothing changed), `null` when it is cancelled
   * or the owner unmounts, or the `validateImageType` message without opening it.
   */
  edit: (file: File, aspect: CropAspect) => Promise<File | string | null>;
  /** Render it where the editor should mount. */
  dialog: ReactNode;
};

export function useImageEditor(): ImageEditor {
  // The first request is the one shown; the rest wait their turn.
  const queue = useRef<Request[]>([]);
  const seq = useRef(0);
  const [job, setJob] = useState<Job | null>(null);
  // The preview url is made when an edit is shown and revoked when it ends (not in an effect of the
  // dialog: StrictMode's extra cleanup would revoke it before the image loads).
  const src = useRef<string | null>(null);

  const show = useCallback(() => {
    if (src.current) URL.revokeObjectURL(src.current);
    src.current = null;
    const next = queue.current[0];
    if (!next) {
      setJob(null);
      return;
    }
    src.current = URL.createObjectURL(next.file);
    seq.current += 1;
    setJob({ key: seq.current, file: next.file, src: src.current, aspect: next.aspect });
  }, []);

  useEffect(
    () => () => {
      // Leaving the page ends every edit, open or waiting.
      const pending = queue.current;
      queue.current = [];
      for (const r of pending) r.resolve(null);
      if (src.current) URL.revokeObjectURL(src.current);
      src.current = null;
    },
    [],
  );

  const edit = useCallback(
    (file: File, aspect: CropAspect) => {
      const problem = validateImageType(file);
      if (problem) return Promise.resolve(problem);
      return new Promise<File | null>((resolve) => {
        queue.current.push({ file, aspect, resolve });
        if (queue.current.length === 1) show();
      });
    },
    [show],
  );

  const finish = (f: File | null) => {
    const done = queue.current.shift();
    show();
    done?.resolve(f);
  };

  const dialog = job ? (
    <ImageEditDialog
      key={job.key}
      file={job.file}
      src={job.src}
      aspect={job.aspect}
      onDone={finish}
      onCancel={() => {
        finish(null);
      }}
    />
  ) : null;

  return { edit, dialog };
}
