import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ImageEditDialog } from '../components/ImageEditDialog';
import type { CropAspect } from '../model/image-edit';
import type { EditedImage } from '../model/upload-folder';
import { validateImageType } from '../model/validate-image-file';

type Request = {
  file: File;
  aspect: CropAspect;
  defaultFolder: string;
  resolve: (r: EditedImage | null) => void;
};
type Job = { key: number; req: Request; src: string };

export type ImageEditor = {
  /**
   * Opens the editor on `file`, or queues it behind the one open (several images pasted at once).
   * Resolves with the edited file (the original when nothing changed) and the folder chosen
   * (`null`: `defaultFolder`), `null` when it is cancelled or the owner unmounts, or the
   * `validateImageType` message without opening it.
   */
  edit: (
    file: File,
    aspect: CropAspect,
    defaultFolder: string,
  ) => Promise<EditedImage | string | null>;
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
    setJob({ key: seq.current, req: next, src: src.current });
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
    (file: File, aspect: CropAspect, defaultFolder: string) => {
      const problem = validateImageType(file);
      if (problem) return Promise.resolve(problem);
      return new Promise<EditedImage | null>((resolve) => {
        queue.current.push({ file, aspect, defaultFolder, resolve });
        if (queue.current.length === 1) show();
      });
    },
    [show],
  );

  /**
   * Ends `req` only while it is the one shown: an export that finishes after its dialog was
   * cancelled must not answer the next request.
   */
  const finish = (req: Request, r: EditedImage | null) => {
    if (queue.current[0] !== req) return;
    queue.current.shift();
    show();
    req.resolve(r);
  };

  const dialog = job ? (
    <ImageEditDialog
      key={job.key}
      file={job.req.file}
      src={job.src}
      aspect={job.req.aspect}
      defaultFolder={job.req.defaultFolder}
      onDone={(file, folder) => {
        finish(job.req, { file, folder });
      }}
      onCancel={() => {
        finish(job.req, null);
      }}
    />
  ) : null;

  return { edit, dialog };
}
