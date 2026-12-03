import type { ProblemError } from '@/shared/api/errors';
import type { PostBody, PostDto, PostList, PostListItem, PostQuery } from '../api/repo';
import type { Block, EditorDoc } from './blocks';
import { hasLocalImages, type LocalImage } from './local-images';

export type { PostBody, PostDto, PostList, PostListItem };
export { hasLocalImages };
export type { LocalImage };

export type PostStatus = PostListItem['status'];

/** P4-3: what the posts list URL holds. `null` / `''` / page 1 are "Tất cả". */
export type PostListParams = {
  cat: string | null;
  status: PostStatus | null;
  q: string;
  page: number;
};

export const POSTS_PER_PAGE = 8;

export const postKeys = {
  all: ['posts'] as const,
  list: (p: PostListParams) => ['posts', 'list', p] as const,
  total: ['posts', 'total'] as const,
  detail: (id: string) => ['posts', 'detail', id] as const,
};

export const STATUS_LABEL: Record<PostStatus, string> = {
  published: 'Đã xuất bản',
  draft: 'Bản nháp',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_Q = 200;
/** openapi caps `page`; anything above would be a 400, so it clamps and lands on the past-end state. */
const MAX_PAGE = 100000;

/** Reads the URL; values the API would reject (not a uuid, unknown status, bad page) are dropped. */
export function paramsFromSearch(sp: URLSearchParams): PostListParams {
  const cat = sp.get('cat') ?? '';
  const status = sp.get('status');
  const page = Number(sp.get('page') ?? '1');
  return {
    cat: UUID.test(cat) ? cat : null,
    status: status === 'draft' || status === 'published' ? status : null,
    q: (sp.get('q') ?? '').trim().slice(0, MAX_Q),
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

export function toPostQuery({ cat, status, q, page }: PostListParams): PostQuery {
  return {
    ...(cat ? { cat } : {}),
    ...(status ? { status } : {}),
    ...(q ? { q } : {}),
    page,
    perPage: POSTS_PER_PAGE,
  };
}

export function lastPage(total: number): number {
  return Math.max(1, Math.ceil(total / POSTS_PER_PAGE));
}

/** "Hiển thị 9–16 trên 20 bài"; "0 bài" when nothing matches; "{total} bài" past the last page. */
export function rangeLabel(page: number, total: number): string {
  if (total === 0) return '0 bài';
  const from = (page - 1) * POSTS_PER_PAGE + 1;
  if (from > total) return `${String(total)} bài`;
  const to = Math.min(page * POSTS_PER_PAGE, total);
  return `Hiển thị ${String(from)}–${String(to)} trên ${String(total)} bài`;
}

/**
 * The cover image: from the library, picked from the computer (not uploaded yet, P4b-13), gone from
 * the library, or none.
 */
export type CoverValue =
  | { kind: 'media'; mediaId: string; url: string }
  | { kind: 'local'; image: LocalImage }
  /** `coverMediaId` is set but the image is gone from the library (`cover: null`); can be removed. */
  | { kind: 'missing'; mediaId: string }
  | null;

/** What the editor page edits; `diffPostForm` turns it into a request body. */
export type PostForm = {
  title: string;
  slug: string;
  slugLocked: boolean;
  excerpt: string;
  content: EditorDoc;
  categoryId: string | null;
  date: string;
  featured: boolean;
  cover: CoverValue;
  alt: string;
  kw: string;
  meta: string;
  noindex: boolean;
};

/**
 * Keys a rebase takes whole (`useRebasingForm` `leaves`): the content (P4b-8), and the cover,
 * whose variants share no shape, so merging them key by key would mix two pictures.
 */
export const POST_FORM_LEAVES = ['content', 'cover'] as const satisfies readonly (keyof PostForm)[];

export function toPostForm(dto: PostDto): PostForm {
  const { time, version, blocks } = dto.content;
  return {
    title: dto.title,
    slug: dto.slug,
    slugLocked: dto.slugLocked,
    excerpt: dto.excerpt,
    // `data` is opaque in openapi; its shapes are the hand-typed ones of blocks.ts (spec §4.5).
    content: { time, version, blocks: blocks as Block[] },
    categoryId: dto.categoryId,
    date: dto.date,
    featured: dto.featured,
    // The full image (not the 400×400 thumb): the cover field previews it at 16:9.
    cover: dto.cover
      ? { kind: 'media', mediaId: dto.cover.id, url: dto.cover.url }
      : dto.coverMediaId !== null
        ? { kind: 'missing', mediaId: dto.coverMediaId }
        : null,
    alt: dto.alt,
    kw: dto.kw,
    meta: dto.meta,
    noindex: dto.noindex,
  };
}

/** `/posts/new` (P4b-2): nothing typed yet, no request made. */
export function emptyPostForm(): PostForm {
  return {
    title: '',
    slug: '',
    slugLocked: false,
    excerpt: '',
    content: { blocks: [] },
    categoryId: null,
    date: '',
    featured: false,
    cover: null,
    alt: '',
    kw: '',
    meta: '',
    noindex: false,
  };
}

/** Whether two docs hold the same blocks, whatever key order or doc `time` they carry. */
export function sameBlocks(a: EditorDoc, b: EditorDoc): boolean {
  return stableJson(a.blocks) === stableJson(b.blocks);
}

/** JSON with object keys sorted, so the key order Editor.js or the backend used does not count. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  );
}

const SCALARS = [
  'title',
  'excerpt',
  'categoryId',
  'date',
  'featured',
  'alt',
  'kw',
  'meta',
  'noindex',
] as const satisfies readonly (keyof PostForm & keyof PostBody)[];

/** A local cover counts as none here: `diffPostForm` refuses it before this matters. */
function coverMediaId(cover: CoverValue): string | null {
  return cover?.kind === 'media' || cover?.kind === 'missing' ? cover.mediaId : null;
}

/**
 * Slug (P4b-6, backend manage-posts `save`): a typed slug locks by itself, and an unlocked post
 * regenerates its slug from the title, so the form's auto slug is never sent.
 */
function slugChanges(initial: PostForm, current: PostForm): Partial<PostBody> {
  if (!current.slugLocked) return initial.slugLocked ? { slugLocked: false } : {};
  if (current.slug !== initial.slug) return { slug: current.slug };
  return initial.slugLocked ? {} : { slugLocked: true };
}

/** The diff without the local image check (local images count as no change here). */
function changes(initial: PostForm, current: PostForm): Partial<PostBody> {
  const body: Partial<PostBody> = slugChanges(initial, current);
  for (const key of SCALARS) {
    if (initial[key] !== current[key]) Object.assign(body, { [key]: current[key] });
  }
  if (stableJson(initial.content.blocks) !== stableJson(current.content.blocks)) {
    body.content = current.content;
  }
  const cover = coverMediaId(current.cover);
  if (cover !== coverMediaId(initial.cover)) body.coverMediaId = cover;
  return body;
}

/**
 * Only the fields that changed, for the save path. `content` compares the blocks (ids included:
 * the backend keeps them), not the doc `time` or `version`, and is sent whole. Throws while
 * `current` still holds an image picked from the computer: `replaceLocalImages` must run first.
 */
export function diffPostForm(initial: PostForm, current: PostForm): Partial<PostBody> {
  if (hasLocalImages(current)) throw new Error('Local images must be uploaded first');
  return changes(initial, current);
}

/** For the UI ("Có thay đổi chưa lưu", leave guard): never throws; a waiting local image is a change. */
export function isPostFormDirty(initial: PostForm, current: PostForm): boolean {
  return hasLocalImages(current) || Object.keys(changes(initial, current)).length > 0;
}

/** `POST_INVALID` / `VALIDATION_FAILED` paths shown under a field of the editor (P4b-9). */
export type PostErrorField =
  'title' | 'slug' | 'categoryId' | 'coverMediaId' | 'excerpt' | 'meta' | 'kw' | 'alt' | 'date';

const ERROR_FIELDS: ReadonlySet<string> = new Set<PostErrorField>([
  'title',
  'slug',
  'categoryId',
  'coverMediaId',
  'excerpt',
  'meta',
  'kw',
  'alt',
  'date',
]);

const BLOCK_PATH = /^content\.blocks\.(\d+)(?:\.|$)/;

/**
 * Splits a problem's field errors (P4b-9): a field's first message goes under it, `content.blocks.<i>…`
 * to the block list, anything else to `other`.
 */
export function postErrorPaths(problem: Pick<ProblemError, 'fieldErrors'>): {
  fields: Partial<Record<PostErrorField, string>>;
  blocks: { index: number; message: string }[];
  other: string[];
} {
  const fields: Partial<Record<PostErrorField, string>> = {};
  const blocks: { index: number; message: string }[] = [];
  const other: string[] = [];
  for (const { path, message } of problem.fieldErrors) {
    const block = BLOCK_PATH.exec(path);
    if (block?.[1] !== undefined) {
      blocks.push({ index: Number(block[1]), message });
    } else if (ERROR_FIELDS.has(path)) {
      fields[path as PostErrorField] ??= message;
    } else {
      other.push(message);
    }
  }
  return { fields, blocks, other };
}
