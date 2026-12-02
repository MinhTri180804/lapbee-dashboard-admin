import { ArrowLeft } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { useCategories } from '@/features/categories';
import { MediaPicker, validateImageFile } from '@/features/media';
import { isProblem } from '@/shared/api/errors';
import { useCan } from '@/shared/auth/permissions';
import { useRebasingForm, type Server } from '@/shared/form/use-rebasing-form';
import { useUnsavedGuard } from '@/shared/form/use-unsaved-guard';
import { Badge, buttonClass, Spinner } from '@/shared/ui';
import { CoverField } from '../components/CoverField';
import {
  BlockEditor,
  type BlockEditorHandle,
  type LibraryImage,
} from '../components/editor/BlockEditor';
import { PublishCard } from '../components/PublishCard';
import { SeoPanel, WordCount } from '../components/SeoPanel';
import { SerpPreview } from '../components/SerpPreview';
import { SlugField } from '../components/SlugField';
import { usePost } from '../hooks/use-post';
import {
  emptyPostForm,
  hasLocalImages,
  isPostFormDirty,
  sameBlocks,
  STATUS_LABEL,
  toPostForm,
  type LocalImage,
  type PostDto,
  type PostForm,
} from '../model/adapters';
import { blocksToMarkdown } from '../model/blocks-to-markdown';
import { sameContent } from '../model/content-projection';
import type { EditorDoc } from '../model/blocks';
import { analyze, slugify } from '../model/seo';
import styles from './PostEditorPage.module.css';

/** What the header's action slot gets (Task 6 adds save, publish, unpublish and delete there). */
export type PostEditorApi = {
  /** Null until the post is created. */
  id: string | null;
  /** The latest server copy, null for a new post. */
  post: PostDto | null;
  form: UseFormReturn<PostForm>;
  /** Values and version the form opened with or was last rebased onto; send this version. */
  baseline: { readonly initial: PostForm; readonly version: number };
  /** Saves the editor's pending change into the form, then returns the form values. */
  flush: () => Promise<PostForm>;
  /** Call on `VERSION_CONFLICT`: the reload is rebased under the edits (P4b-8). */
  onConflict: () => void;
  rebaseFromSent: (next: { values: PostForm; version: number }, sent: PostForm) => void;
  resetTo: (next: { values: PostForm; version: number }) => void;
  /** Images picked from the computer, by key (P4b-13); kept across conflict rebases. */
  localImages: Map<string, LocalImage>;
  /** Puts the caret in a block (P4b-9). */
  focusBlock: (blockId: string) => void;
  dirty: boolean;
  readOnly: boolean;
};

export type PostEditorPageProps = {
  /** The header's action buttons (Task 6). */
  Actions?: ComponentType<{ api: PostEditorApi }>;
};

/** `/posts/new` and `/posts/:id`. */
export function PostEditorPage({ Actions }: PostEditorPageProps) {
  const { id } = useParams();
  if (id === undefined) return <PostEditor key="new" id={null} live={null} Actions={Actions} />;
  return <LoadPost key={id} id={id} Actions={Actions} />;
}

function LoadPost({ id, Actions }: { id: string; Actions: PostEditorPageProps['Actions'] }) {
  // Only a failed first load shows an error: a failed refetch keeps the data and the edits.
  const { data, error, isError } = usePost(id);
  if (data === undefined) {
    if (isProblem(error, 'NOT_FOUND')) return <PostNotFound />;
    return isError ? (
      <p role="alert">Không tải được bài viết. Thử lại sau.</p>
    ) : (
      <Spinner fullPage />
    );
  }
  return <PostEditor id={id} live={data} Actions={Actions} />;
}

function PostNotFound() {
  return (
    <div className={styles.notFound}>
      <p>Không tìm thấy bài viết.</p>
      <Link to="/posts">Về danh sách bài</Link>
    </div>
  );
}

/** A blob preview of each picked file, revoked when the page goes away. */
function useLocalImages() {
  // One map for the page's life, mutated in place (a conflict rebase keeps it).
  const [registry] = useState(() => new Map<string, LocalImage>());
  useEffect(
    () => () => {
      for (const image of registry.values()) URL.revokeObjectURL(image.previewUrl);
      registry.clear();
    },
    [registry],
  );
  const add = useCallback(
    (file: File): LocalImage => {
      const image: LocalImage = {
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      };
      registry.set(image.key, image);
      return image;
    },
    [registry],
  );
  return { registry, add };
}

/** `pickFromLibrary` of the image tool: opens the picker and resolves with the choice. */
function useLibraryPick() {
  const resolver = useRef<((m: LibraryImage | null) => void) | null>(null);
  const [open, setOpen] = useState(false);
  const pick = useCallback(
    () =>
      new Promise<LibraryImage | null>((r) => {
        // A pick still waiting (another image block) ends without a choice.
        resolver.current?.(null);
        resolver.current = r;
        setOpen(true);
      }),
    [],
  );
  const close = (m: LibraryImage | null) => {
    const r = resolver.current;
    resolver.current = null;
    setOpen(false);
    r?.(m);
  };
  const picker = !open ? null : (
    <MediaPicker
      open
      title="Chọn ảnh"
      allowUpload={false}
      onClose={() => {
        close(null);
      }}
      onPick={(m) => {
        close({ mediaId: m.id, url: m.url, width: m.width, height: m.height });
      }}
    />
  );
  return { pick, picker };
}

function PostEditor({
  id,
  live,
  Actions,
}: {
  id: string | null;
  live: PostDto | null;
  Actions: PostEditorPageProps['Actions'];
}) {
  const titleErrorId = useId();
  const canUpdate = useCan('post.update');
  const canCreate = useCan('post.create');
  const readOnly = id === null ? !canCreate : !canUpdate;
  const categories = useCategories(useCan('category.read'));

  const [opened] = useState(() => (live ? toPostForm(live) : emptyPostForm()));
  const form = useForm<PostForm>({ defaultValues: opened });
  useWatch({ control: form.control });
  const values = form.getValues();

  const editorRef = useRef<BlockEditorHandle>(null);
  /** Editor.js reported an edit whose debounced doc has not reached the form yet. */
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const setPendingEdit = (next: boolean) => {
    pendingRef.current = next;
    setPending(next);
  };
  const [gone, setGone] = useState(false);
  /** `adoptEditorContent` below, for the rebase callback declared before it. */
  const adoptRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const server: Server<PostForm> = useMemo(
    () => (live ? { values: toPostForm(live), version: live.version } : null),
    [live],
  );

  const rebasing = useRebasingForm({
    form,
    server,
    leaves: ['content'],
    onGone: () => {
      setGone(true);
    },
    onRebased: (merged, next, { since, fromSent }) => {
      // P4b-8: the content is one leaf. Kept when edited (a pending edit included), else the
      // server's doc is loaded into the editor.
      if (pendingRef.current || !sameBlocks(merged.content, next.content)) {
        void editorRef.current?.flush();
        return;
      }
      if (
        fromSent &&
        !hasLocalImages({ ...since, cover: null }) &&
        sameContent(since.content, next.content)
      ) {
        // A save the server stored as sent (only spelt the way it reads back): the editor keeps
        // showing it, with its caret and undo history. A doc the server changed (sanitised
        // markup, links) or whose local images became media is rendered, below.
        setBaselineValues((b) => ({ ...b, content: since.content }));
        form.setValue('content', since.content);
        return;
      }
      void editorRef.current?.render(next.content).then(() => adoptRef.current());
    },
  });
  const { baseline, setBaselineValues } = rebasing;

  /**
   * Editor.js saves a loaded doc slightly differently from the server's copy (embed fields, table
   * `stretched`, list `meta`): its own save of an untouched doc becomes the content baseline, so
   * opening (or reloading) a post is never dirty.
   */
  const adoptEditorContent = useCallback(async () => {
    const before = form.getValues('content');
    const doc = await editorRef.current?.flush();
    if (!doc || pendingRef.current) return;
    // Not when the content moved while the flush ran (an edit, a rebase) or was edited before.
    if (!sameBlocks(form.getValues('content'), before)) return;
    if (!sameBlocks(before, baseline.initial.content)) return;
    setBaselineValues((b) => ({ ...b, content: doc }));
    // Also re-renders, so the dirty state reads the new baseline.
    form.setValue('content', doc);
  }, [form, baseline, setBaselineValues]);

  useEffect(() => {
    adoptRef.current = adoptEditorContent;
    void adoptEditorContent();
  }, [adoptEditorContent]);

  const local = useLocalImages();
  const library = useLibraryPick();

  const dirty = isPostFormDirty(baseline.initial, values) || pending;
  const guard = useUnsavedGuard(dirty && !gone);

  const set = <K extends keyof PostForm>(name: K, value: PostForm[K]) => {
    // Typed through the path of a top-level key; RHF's path types do not narrow on K.
    form.setValue(name as never, value as never, { shouldDirty: true });
  };

  const shownSlug = values.slugLocked ? values.slug : slugify(values.title);
  const seo = useMemo(
    () =>
      analyze({
        title: values.title,
        slug: shownSlug,
        kw: values.kw,
        meta: values.meta,
        body: blocksToMarkdown(values.content.blocks),
        alt: values.alt,
      }),
    [values.title, shownSlug, values.kw, values.meta, values.content.blocks, values.alt],
  );

  const errors = form.formState.errors;
  const message = (name: keyof PostForm) => errors[name]?.message;

  const api: PostEditorApi = {
    id,
    post: live,
    form,
    baseline,
    flush: async () => {
      await editorRef.current?.flush();
      return form.getValues();
    },
    onConflict: rebasing.onConflict,
    rebaseFromSent: rebasing.rebaseFromSent,
    resetTo: rebasing.resetTo,
    localImages: local.registry,
    focusBlock: (blockId) => {
      editorRef.current?.focusBlock(blockId);
    },
    dirty,
    readOnly,
  };

  if (gone) return <PostNotFound />;
  const status = live?.status ?? 'draft';
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <div className={styles.barSide}>
          <Link to="/posts" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft size={16} aria-hidden="true" />
            Bài đăng
          </Link>
          <span className={styles.divider} aria-hidden="true" />
          <span className="lb-label">{id === null ? 'Bài mới' : 'Sửa bài'}</span>
          <Badge tone={status === 'published' ? 'success' : 'neutral'}>
            {STATUS_LABEL[status]}
          </Badge>
        </div>
        <div className={styles.barSide}>
          {readOnly ? (
            <span className="lb-label">
              {id === null ? 'Bạn không có quyền tạo bài' : 'Bạn không có quyền sửa bài'}
            </span>
          ) : dirty ? (
            <span className="lb-label">Có thay đổi chưa lưu</span>
          ) : null}
          {Actions ? <Actions api={api} /> : null}
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.main}>
          <CoverField
            value={values.cover}
            alt={values.alt}
            readOnly={readOnly}
            error={message('cover')}
            altError={message('alt')}
            onChange={(cover) => {
              set('cover', cover);
            }}
            onPickLocal={(file) => {
              set('cover', { kind: 'local', image: local.add(file) });
            }}
            onAltChange={(alt) => {
              set('alt', alt);
            }}
          />
          <div className={styles.titleBlock}>
            <textarea
              className={styles.title}
              rows={2}
              aria-label="Tiêu đề bài viết"
              placeholder="Tiêu đề bài viết"
              value={values.title}
              maxLength={200}
              disabled={readOnly}
              aria-invalid={message('title') ? true : undefined}
              aria-describedby={message('title') ? titleErrorId : undefined}
              onChange={(e) => {
                set('title', e.target.value);
              }}
            />
            {message('title') ? (
              <p id={titleErrorId} className={styles.error}>
                {message('title')}
              </p>
            ) : null}
            <SlugField
              title={values.title}
              slug={values.slug}
              slugLocked={values.slugLocked}
              savedSlug={live?.slug ?? ''}
              publishedOnce={live?.publishedAt != null}
              readOnly={readOnly}
              error={message('slug')}
              onChange={({ slug, slugLocked }) => {
                set('slug', slug);
                set('slugLocked', slugLocked);
              }}
            />
          </div>
          <div className={styles.editorBar}>
            <span className="lb-label">Nội dung</span>
            <WordCount result={seo} />
          </div>
          <BlockEditor
            ref={editorRef}
            initial={opened.content}
            readOnly={readOnly}
            onTouched={() => {
              setPendingEdit(true);
            }}
            onChange={(doc: EditorDoc, { settled }) => {
              form.setValue('content', doc, { shouldDirty: true });
              // Not settled: a newer edit is still on its way.
              if (settled) setPendingEdit(false);
            }}
            onSettled={() => {
              setPendingEdit(false);
            }}
            pickFromLibrary={library.pick}
            addLocalImage={(file) => validateImageFile(file) ?? local.add(file)}
          />
        </div>

        <aside className={styles.side}>
          <SeoPanel
            result={seo}
            kw={values.kw}
            readOnly={readOnly}
            error={message('kw')}
            onKwChange={(kw) => {
              set('kw', kw);
            }}
          />
          <SerpPreview
            title={values.title}
            slug={shownSlug}
            meta={values.meta}
            excerpt={values.excerpt}
            date={values.date}
            readOnly={readOnly}
            errors={{ meta: message('meta'), excerpt: message('excerpt') }}
            onMetaChange={(meta) => {
              set('meta', meta);
            }}
            onExcerptChange={(excerpt) => {
              set('excerpt', excerpt);
            }}
          />
          <PublishCard
            values={values}
            categories={categories.data?.map(({ id: c, name }) => ({ id: c, name })) ?? null}
            categoryName={live?.category?.name ?? null}
            readOnly={readOnly}
            errors={{ date: message('date'), categoryId: message('categoryId') }}
            onChange={(patch) => {
              for (const [key, value] of Object.entries(patch)) {
                set(key as keyof typeof patch, value as never);
              }
            }}
          />
        </aside>
      </div>
      {library.picker}
      {guard}
    </div>
  );
}
