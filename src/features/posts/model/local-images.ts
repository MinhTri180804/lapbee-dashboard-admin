/**
 * Images picked from the computer (P4b-13): kept in memory with a `blob:` preview until the post is
 * saved, then uploaded and swapped for their media. Pure: the caller creates and revokes the
 * preview urls (`URL.createObjectURL`), this module only reads and rewrites the form.
 */
import type { UploadFolder } from '@/features/media';
import type { PostForm } from './adapters';
import type { Block, ImageData, LocalImageFile } from './blocks';

/** `folder`: a folder chosen in the image editor; absent or `null` saves it in the post's folder. */
export type LocalImage = { key: string; file: File; previewUrl: string; folder?: UploadFolder };

/** What an upload gives back for one local image. */
export type UploadedImage = { mediaId: string; url: string; width: number; height: number };

const PREFIX = 'local:';

/** The `data.file.mediaId` of an image block holding local image `key`. */
export function localMediaId(key: string): LocalImageFile['mediaId'] {
  return `${PREFIX}${key}`;
}

/** The local image key of a block image, or null for a library image. */
export function localKey(file: ImageData['file']): string | null {
  return file.mediaId.startsWith(PREFIX) ? file.mediaId.slice(PREFIX.length) : null;
}

/** Whether the form still holds an image that is not uploaded (content or cover). */
export function hasLocalImages(form: PostForm): boolean {
  return (
    form.cover?.kind === 'local' ||
    form.content.blocks.some((b) => b.type === 'image' && localKey(b.data.file) !== null)
  );
}

/** An image block holds a local image whose file the page no longer has. */
export class MissingLocalImageError extends Error {
  constructor(
    readonly key: string,
    readonly blockId: string | null,
  ) {
    super(`Local image ${key} is not in the registry`);
    this.name = 'MissingLocalImageError';
  }
}

/**
 * The local images still to upload: those of image blocks in order of appearance (each once), and
 * the cover. A key missing from `registry` (the block outlived its file) throws
 * `MissingLocalImageError`, naming the block.
 */
export function localImagesIn(
  form: PostForm,
  registry: Map<string, LocalImage>,
): { content: LocalImage[]; cover: LocalImage | null } {
  const content: LocalImage[] = [];
  const seen = new Set<string>();
  for (const block of form.content.blocks) {
    if (block.type !== 'image') continue;
    const key = localKey(block.data.file);
    if (key === null || seen.has(key)) continue;
    const image = registry.get(key);
    if (!image) throw new MissingLocalImageError(key, block.id ?? null);
    seen.add(key);
    content.push(image);
  }
  return { content, cover: form.cover?.kind === 'local' ? form.cover.image : null };
}

function replaceInBlock(block: Block, uploaded: Map<string, UploadedImage>): Block {
  if (block.type !== 'image') return block;
  const key = localKey(block.data.file);
  const media = key === null ? undefined : uploaded.get(key);
  if (!media) return block;
  const { mediaId, url, width, height } = media;
  return { ...block, data: { ...block.data, file: { mediaId, url, width, height } } };
}

/**
 * The form with every uploaded local image swapped for its media (blocks and cover); local images
 * not in `uploaded` and library images are left as they are. Returns a new form.
 */
export function replaceLocalImages(form: PostForm, uploaded: Map<string, UploadedImage>): PostForm {
  const coverMedia = form.cover?.kind === 'local' ? uploaded.get(form.cover.image.key) : undefined;
  return {
    ...form,
    content: {
      ...form.content,
      blocks: form.content.blocks.map((b) => replaceInBlock(b, uploaded)),
    },
    cover: coverMedia
      ? { kind: 'media', mediaId: coverMedia.mediaId, url: coverMedia.url }
      : form.cover,
  };
}
