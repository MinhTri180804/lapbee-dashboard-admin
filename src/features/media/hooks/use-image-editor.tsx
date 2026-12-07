import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ImageEditDialog } from '../components/ImageEditDialog';
import type { CropAspect } from '../model/image-edit';
import { validateImageType } from '../model/validate-image-file';

type Job = { key: number; file: File; aspect: CropAspect };

export type ImageEditor = {
  /**
   * Opens the editor on `file`. Resolves with the edited file (the original when nothing changed),
   * `null` when it is cancelled, or the `validateImageType` message without opening it.
   */
  edit: (file: File, aspect: CropAspect) => Promise<File | string | null>;
  /** Render it where the editor should mount. */
  dialog: ReactNode;
};

export function useImageEditor(): ImageEditor {
  const resolver = useRef<((f: File | null) => void) | null>(null);
  const seq = useRef(0);
  const [job, setJob] = useState<Job | null>(null);

  const edit = useCallback((file: File, aspect: CropAspect) => {
    const problem = validateImageType(file);
    if (problem) return Promise.resolve(problem);
    return new Promise<File | null>((resolve) => {
      // An edit still open ends without a file.
      resolver.current?.(null);
      resolver.current = resolve;
      seq.current += 1;
      setJob({ key: seq.current, file, aspect });
    });
  }, []);

  const finish = (f: File | null) => {
    const r = resolver.current;
    resolver.current = null;
    setJob(null);
    r?.(f);
  };

  const dialog = job ? (
    <ImageEditDialog
      key={job.key}
      file={job.file}
      aspect={job.aspect}
      onDone={finish}
      onCancel={() => {
        finish(null);
      }}
    />
  ) : null;

  return { edit, dialog };
}
