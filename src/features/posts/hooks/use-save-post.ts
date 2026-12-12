import { useCallback, useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { uploadErrorText, useMediaWriters, type UploadedMedia } from '@/features/media';
import { diffPostForm, toPostForm, type PostDto, type PostForm } from '../model/adapters';
import {
  localImagesIn,
  MissingLocalImageError,
  replaceLocalImages,
  type LocalImage,
} from '../model/local-images';
import { slugify } from '../model/seo';
import { useCreatePost, usePublishPost, useUpdatePost } from './use-post-mutations';

/** "Lưu nháp", "Lưu" (a published post) or "Xuất bản" (P4b-3). */
export type SaveMode = 'draft' | 'save' | 'publish';

export type SaveState = {
  step: 'idle' | 'uploading' | 'saving' | 'publishing';
  /** The button that started the run. */
  mode?: SaveMode;
  /** Images uploaded so far in this run, of `total` still to upload when it started. */
  uploaded: number;
  total: number;
  /** The local image whose upload stopped the last run. */
  failed?: { key: string; message: string };
};

export type SaveResult = {
  /** The post `POST /posts` created in this run (a new post), even when a later step failed. */
  created: PostDto | null;
} & (
  | { ok: true; post: PostDto | null }
  | { ok: false; stage: 'busy' }
  /** P4b-14: local images to upload but no slug to name their folder; nothing was sent. */
  | { ok: false; stage: 'folder-name' }
  | { ok: false; stage: 'folder'; error: unknown }
  | { ok: false; stage: 'upload'; key: string; message: string }
  /** An image block holds a local image whose file is gone; nothing was sent. */
  | { ok: false; stage: 'missing-image'; blockId: string | null; message: string }
  /** `sent`: the values the request carried (local images already swapped for media). */
  | { ok: false; stage: 'save'; error: unknown; sent: PostForm }
  /** `saved`: the save before it, when there was one; the form is rebased on it. */
  | { ok: false; stage: 'publish'; error: unknown; saved: PostDto | null }
);

export type SavePostDeps = {
  /** Null for a post not created yet. */
  id: string | null;
  form: UseFormReturn<PostForm>;
  /** The values and version the form was opened with or last rebased onto. */
  baseline: { readonly initial: PostForm; readonly version: number };
  /** Saves the editor's pending change into the form. */
  flush: () => Promise<void>;
  /** Images picked from the computer, by key (the page's registry). */
  localImages: Map<string, LocalImage>;
  rebaseFromSent: (next: { values: PostForm; version: number }, sent: PostForm) => void;
};

/** P4b-13: the folders images from the computer go to. */
const ROOT_FOLDER = 'Bài viết';
const COVER_FOLDER = 'Ảnh bìa';

const IDLE: SaveState = { step: 'idle', uploaded: 0, total: 0 };

/** The backend's `FOLDER_NAME_MAX` (lapbee-backend media/domain/limits.ts). */
const FOLDER_NAME_MAX = 100;

const MISSING_IMAGE = 'Ảnh không còn, hãy chọn lại.';

/**
 * The post's own folder as the image editor shows it: `Bài viết / <slug>` (`/ Ảnh bìa` for the
 * cover), or a note that it is made on save while the post has no slug.
 */
export function postFolderLabel(slug: string, cover = false): string {
  const name = folderName(slug);
  if (name === '') {
    return cover
      ? `Thư mục của bài / ${COVER_FOLDER} (tạo khi lưu)`
      : 'Thư mục của bài (tạo khi lưu)';
  }
  return [ROOT_FOLDER, name, ...(cover ? [COVER_FOLDER] : [])].join(' / ');
}

/** `slug` as a folder name: at most `FOLDER_NAME_MAX` characters, cut after a whole word. */
export function folderName(slug: string): string {
  const name = slug.trim();
  if (name.length <= FOLDER_NAME_MAX) return name;
  // One character more, so a `-` right after the limit keeps the word before it.
  const head = name.slice(0, FOLDER_NAME_MAX + 1);
  const at = head.lastIndexOf('-');
  const cut = at > 0 ? head.slice(0, at) : name.slice(0, FOLDER_NAME_MAX);
  return cut.replace(/-+$/, '');
}

/** The server copy as the form's next baseline. */
function serverValues(dto: PostDto): { values: PostForm; version: number } {
  return { values: toPostForm(dto), version: dto.version };
}

/**
 * The save chain of the editor (P4b-13 to P4b-15): folders → uploads (one at a time) → swap the
 * local images for their media → `POST` or `PATCH` → `POST /publish`. One run at a time; nothing
 * is ever sent again on its own. Uploaded images are remembered for the page's life, so a run
 * that failed later does not upload them twice.
 */
export function useSavePost(deps: SavePostDeps): {
  state: SaveState;
  savePost: (mode: SaveMode) => Promise<SaveResult>;
} {
  const latest = useRef(deps);
  useEffect(() => {
    latest.current = deps;
  });
  const writers = useMediaWriters();
  const create = useCreatePost();
  const update = useUpdatePost();
  const publish = usePublishPost();
  const [state, setState] = useState<SaveState>(IDLE);
  /** Set synchronously, so a double click starts one run (state would only show it later). */
  const running = useRef(false);
  /** Local image key → its media, for the page's life (P4b-15). */
  const [uploaded] = useState(() => new Map<string, UploadedMedia>());

  /**
   * After a save: the blob previews of the images it swapped are revoked, unless the form still
   * shows them (content edited while the save ran, so the user's copy was kept).
   */
  const release = useCallback(
    (images: LocalImage[]) => {
      const { form, localImages } = latest.current;
      let left: ReturnType<typeof localImagesIn>;
      try {
        left = localImagesIn(form.getValues(), localImages);
      } catch (error) {
        // A block lost its file meanwhile: keep every preview, the next save reports the block.
        if (error instanceof MissingLocalImageError) return;
        throw error;
      }
      const shown = new Set(
        [...left.content, ...(left.cover ? [left.cover] : [])].map((i) => i.key),
      );
      for (const image of images) {
        if (shown.has(image.key) || !uploaded.has(image.key)) continue;
        URL.revokeObjectURL(image.previewUrl);
        localImages.delete(image.key);
        uploaded.delete(image.key);
      }
    },
    [uploaded],
  );

  const run = useCallback(
    async (mode: SaveMode): Promise<SaveResult> => {
      const { form, flush, localImages, baseline, rebaseFromSent } = latest.current;
      let id = latest.current.id;
      let created: PostDto | null = null;

      setState({ step: 'saving', mode, uploaded: 0, total: 0 });
      await flush();
      const values = structuredClone(form.getValues());

      // 1–2. Folders and uploads, for the local images still in the form.
      let found: ReturnType<typeof localImagesIn>;
      try {
        found = localImagesIn(values, localImages);
      } catch (error) {
        if (!(error instanceof MissingLocalImageError)) throw error;
        const { blockId } = error;
        return { ok: false, stage: 'missing-image', blockId, message: MISSING_IMAGE, created };
      }
      // The registry's entry: a cloned form value may hold a copy of the file, not the file.
      const cover = found.cover ? (localImages.get(found.cover.key) ?? found.cover) : null;
      const images = [...found.content, ...(cover ? [cover] : [])];
      const waiting = images.filter((image) => !uploaded.has(image.key));
      if (waiting.length > 0) {
        const coverKey = cover?.key ?? null;
        // Images given a folder in the image editor go there; the rest to the post's folders.
        const byDefault = waiting.filter((image) => !image.folder);
        const name = folderName(values.slugLocked ? values.slug : slugify(values.title));
        if (byDefault.length > 0 && name === '')
          return { ok: false, stage: 'folder-name', created };
        const total = waiting.length;
        setState({ step: 'uploading', mode, uploaded: 0, total });
        let contentFolder = '';
        let coverFolder = '';
        try {
          if (byDefault.some((image) => image.key !== coverKey)) {
            contentFolder = await writers.ensureFolderPath([ROOT_FOLDER, name]);
          }
          if (byDefault.some((image) => image.key === coverKey)) {
            coverFolder = await writers.ensureFolderPath([ROOT_FOLDER, name, COVER_FOLDER]);
          }
        } catch (error) {
          return { ok: false, stage: 'folder', error, created };
        }
        for (const [index, image] of waiting.entries()) {
          setState({ step: 'uploading', mode, uploaded: index, total });
          const folder = image.folder?.id ?? (image.key === coverKey ? coverFolder : contentFolder);
          try {
            uploaded.set(image.key, await writers.uploadMediaFile(image.file, folder));
          } catch (error) {
            const message = uploadErrorText(error);
            setState({ ...IDLE, failed: { key: image.key, message } });
            return { ok: false, stage: 'upload', key: image.key, message, created };
          }
        }
      }

      // 3–4. Swap the local images for their media, then create or save.
      const sent = replaceLocalImages(values, uploaded);
      const body = diffPostForm(baseline.initial, sent);
      let post: PostDto | null = null;
      setState({ step: 'saving', mode, uploaded: 0, total: 0 });
      try {
        if (id === null) {
          post = await create.mutateAsync(body);
          created = post;
          id = post.id;
        } else if (Object.keys(body).length > 0) {
          post = await update.mutateAsync({ id, body: { ...body, version: baseline.version } });
        }
      } catch (error) {
        return { ok: false, stage: 'save', error, sent, created };
      }
      if (post) {
        // `values` (the local images in them) is what the form's edits are measured against:
        // the swapped images then count as the server's, and the editor renders its doc.
        rebaseFromSent(serverValues(post), values);
        release(images);
      }
      if (mode !== 'publish') return { ok: true, post, created };

      // 5. Publish, with the version the save returned.
      setState({ step: 'publishing', mode, uploaded: 0, total: 0 });
      try {
        const published = await publish.mutateAsync({ id, version: baseline.version });
        rebaseFromSent(serverValues(published), structuredClone(baseline.initial));
        return { ok: true, post: published, created };
      } catch (error) {
        return { ok: false, stage: 'publish', error, saved: post, created };
      }
    },
    [writers, create, update, publish, uploaded, release],
  );

  const savePost = useCallback(
    async (mode: SaveMode): Promise<SaveResult> => {
      if (running.current) return { ok: false, stage: 'busy', created: null };
      running.current = true;
      try {
        return await run(mode);
      } finally {
        running.current = false;
        setState((s) => (s.failed ? s : IDLE));
      }
    },
    [run],
  );

  return { state, savePost };
}
