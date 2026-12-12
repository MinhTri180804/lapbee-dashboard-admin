import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useCategories } from '@/features/categories';
import {
  fetchRemoteImage,
  FREE_ASPECT,
  MediaPicker,
  useImageEditor,
  validateImageFile,
  type UploadFolder,
} from '@/features/media';
import { isProblem, ReauthCancelledError } from '@/shared/api/errors';
import { useCan } from '@/shared/auth/permissions';
import { messageFor } from '@/shared/form/error-messages';
import { useRebasingForm, type Server } from '@/shared/form/use-rebasing-form';
import { useUnsavedGuard } from '@/shared/form/use-unsaved-guard';
import { formatTime } from '@/shared/lib/format-date';
import { useAutosize } from '@/shared/lib/use-autosize';
import { Badge, buttonClass, ConfirmDialog, Spinner, useToast } from '@/shared/ui';
import { CoverField } from '../components/CoverField';
import {
  BlockEditor,
  type BlockEditorHandle,
  type LibraryImage,
} from '../components/editor/BlockEditor';
import { PostActions } from '../components/PostActions';
import {
  BlockErrorsBox,
  PostErrorsDialog,
  type BlockErrorItem,
  type PostErrorsView,
} from '../components/PostErrors';
import { PublishCard } from '../components/PublishCard';
import { SeoPanel, WordCount } from '../components/SeoPanel';
import { SerpPreview } from '../components/SerpPreview';
import { SlugField } from '../components/SlugField';
import { usePost } from '../hooks/use-post';
import { useDeletePost, useUnpublishPost } from '../hooks/use-post-mutations';
import { postFolderLabel, useSavePost, type SaveMode } from '../hooks/use-save-post';
import {
  emptyPostForm,
  hasLocalImages,
  isPostFormDirty,
  POST_FORM_LEAVES,
  postErrorPaths,
  sameBlocks,
  STATUS_LABEL,
  toPostForm,
  type LocalImage,
  type PostDto,
  type PostErrorField,
  type PostForm,
} from '../model/adapters';
import { blocksToMarkdown } from '../model/blocks-to-markdown';
import { sameContent } from '../model/content-projection';
import type { EditorDoc } from '../model/blocks';
import { localKey } from '../model/local-images';
import { analyze, slugify } from '../model/seo';
import styles from './PostEditorPage.module.css';

/** `/posts/new` and `/posts/:id`. */
export function PostEditorPage() {
  const { id } = useParams();
  if (id === undefined) return <PostEditor key="new" id={null} live={null} />;
  return <LoadPost key={id} id={id} />;
}

function LoadPost({ id }: { id: string }) {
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
  return <PostEditor id={id} live={data} />;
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
    (file: File, folder: UploadFolder = null): LocalImage => {
      const image: LocalImage = {
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        folder,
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

/** Toasts after a save that went through (copy of Task 6). */
const SAVED_TOAST: Record<SaveMode, string> = {
  draft: 'Đã lưu bản nháp',
  save: 'Đã lưu bài viết',
  publish: 'Đã xuất bản bài viết',
};

const NO_FOLDER_NAME = 'Nhập tiêu đề trước khi lưu ảnh tải từ máy.';
const SLUG_TAKEN = 'Đường dẫn này đã được dùng.';

/** Form keys of the fields a `POST_INVALID` / `VALIDATION_FAILED` path names (P4b-9). */
const FIELD_OF: Record<PostErrorField, keyof PostForm> = {
  title: 'title',
  slug: 'slug',
  categoryId: 'categoryId',
  coverMediaId: 'cover',
  excerpt: 'excerpt',
  meta: 'meta',
  kw: 'kw',
  alt: 'alt',
  date: 'date',
};

/**
 * What the page for `/posts/new` hands to the page for the created post (it mounts afresh when
 * the URL becomes `/posts/:id`): the save note and the errors a publish right after the create
 * left, so they are not lost with the old page.
 */
type Carried = {
  savedAt: number | null;
  fields: Partial<Record<keyof PostForm, string>>;
  errors: PostErrorsView | null;
};

function readCarried(state: unknown): Carried | null {
  if (typeof state !== 'object' || state === null || !('postEditor' in state)) return null;
  // Only this page writes it (`navigate` after a create, below).
  return state.postEditor as Carried;
}

/** The server copy as the form's next baseline. */
function serverValues(dto: PostDto): { values: PostForm; version: number } {
  return { values: toPostForm(dto), version: dto.version };
}

function PostEditor({ id, live }: { id: string | null; live: PostDto | null }) {
  const titleErrorId = useId();
  const canUpdate = useCan('post.update');
  const canCreate = useCan('post.create');
  const readOnly = id === null ? !canCreate : !canUpdate;
  const categories = useCategories(useCan('category.read'));
  // "Tải ảnh từ máy" uploads into the post's folders, which it may have to create.
  const canUpload = useCan(['media.upload', 'media.update']);
  const canPick = useCan('media.read');

  const [opened] = useState(() => (live ? toPostForm(live) : emptyPostForm()));
  const form = useForm<PostForm>({ defaultValues: opened });
  useWatch({ control: form.control });
  const values = form.getValues();
  const titleRef = useAutosize<HTMLTextAreaElement>(values.title);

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
    leaves: POST_FORM_LEAVES,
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
  const imageEditor = useImageEditor();

  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const canPublish = useCan('post.publish');
  const canDelete = useCan('post.delete');
  const [carried] = useState(() => readCarried(location.state));
  /** The post this page created (`/posts/new`), until the URL carries its id. */
  const [created, setCreated] = useState<PostDto | null>(null);
  const postId = id ?? created?.id ?? null;
  const current = live ?? created;
  /** When the last save of this page went through (P4b-3 "Đã lưu · HH:MM"). */
  const [savedAt, setSavedAt] = useState(carried?.savedAt ?? null);
  const [problems, setProblems] = useState<PostErrorsView | null>(carried?.errors ?? null);
  const [otherOpen, setOtherOpen] = useState((carried?.errors?.other.length ?? 0) > 0);
  const [confirm, setConfirm] = useState<'unpublish' | 'delete' | null>(null);
  const [leaving, setLeaving] = useState(false);

  const save = useSavePost({
    id: postId,
    form,
    baseline,
    flush: async () => {
      await editorRef.current?.flush();
    },
    localImages: local.registry,
    rebaseFromSent: rebasing.rebaseFromSent,
  });
  const unpublish = useUnpublishPost();
  const remove = useDeletePost();
  const saving = save.state.step !== 'idle';
  const busy = saving || unpublish.isPending || remove.isPending;

  const dirty = isPostFormDirty(baseline.initial, values) || pending;
  const guard = useUnsavedGuard(dirty && !gone && !leaving, {
    hold: saving,
    onHeld: () => {
      toast.show({ kind: 'info', title: 'Đang lưu bài, vui lòng đợi.' });
    },
  });

  const focusBlock = (blockId: string) => {
    editorRef.current?.focusBlock(blockId);
  };

  useEffect(() => {
    if (!carried) return;
    for (const [name, message] of Object.entries(carried.fields)) {
      form.setError(name as keyof PostForm, { type: 'server', message });
    }
    // Read once: a reload of this URL starts clean.
    void navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    // Only on mount, with what the create handed over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // P4b-2: the created post gets its URL once the page is clean, so the leave guard (it reads
    // the last render) lets it through; an edit typed meanwhile waits for its own save.
    if (id !== null || !created || dirty || save.state.step !== 'idle') return;
    const fields: Carried['fields'] = {};
    for (const [name, error] of Object.entries(form.formState.errors)) {
      const message = (error as { message?: unknown } | undefined)?.message;
      if (typeof message === 'string') fields[name as keyof PostForm] = message;
    }
    const handOver: Carried = { savedAt, fields, errors: problems };
    void navigate(`/posts/${created.id}`, { replace: true, state: { postEditor: handOver } });
  }, [id, created, dirty, save.state.step, savedAt, problems, form.formState.errors, navigate]);

  useEffect(() => {
    if (leaving) void navigate('/posts', { replace: true });
  }, [leaving, navigate]);

  /** "Khối {n}: {message}" for a block of the editor, by id; the message alone once it is gone. */
  const showBlockProblem = (title: string, blockId: string | null, message: string) => {
    const at =
      blockId === null ? -1 : form.getValues('content').blocks.findIndex((b) => b.id === blockId);
    if (at < 0) {
      toast.show({ kind: 'error', title: message });
      return;
    }
    showProblems({
      title,
      blocks: [{ blockId, text: `Khối ${String(at + 1)}: ${message}` }],
      other: [],
    });
  };

  /** "Khối {n}" of a backend block index into `doc` (what was sent or stored). */
  const blockItems = (
    blocks: { index: number; message: string }[],
    doc: EditorDoc,
  ): BlockErrorItem[] => {
    const shown = form.getValues('content').blocks;
    return blocks.map(({ index, message }) => {
      const blockId = doc.blocks[index]?.id ?? null;
      // Numbered as the editor shows it now; the index sent when the block is gone.
      const at = blockId === null ? -1 : shown.findIndex((b) => b.id === blockId);
      const n = at >= 0 ? at + 1 : index + 1;
      return { blockId: at >= 0 ? blockId : null, text: `Khối ${String(n)}: ${message}` };
    });
  };

  const showProblems = (view: PostErrorsView) => {
    setProblems(view);
    setOtherOpen(view.other.length > 0);
    const first = view.blocks.find((b) => b.blockId !== null)?.blockId;
    if (first) focusBlock(first);
  };

  /** A failed write: conflicts rebase, field and block errors go where they belong (P4b-9). */
  const handleWriteError = (error: unknown, title: string, doc: EditorDoc) => {
    if (error instanceof ReauthCancelledError) return;
    if (isProblem(error, 'VERSION_CONFLICT')) {
      // The global dialog is open; its "Tải lại" rebases the edits. Nothing is sent again.
      rebasing.onConflict();
      return;
    }
    if (isProblem(error, 'SLUG_TAKEN')) {
      form.setError('slug', { type: 'server', message: SLUG_TAKEN });
      return;
    }
    if (
      (isProblem(error, 'POST_INVALID') || isProblem(error, 'VALIDATION_FAILED')) &&
      error.fieldErrors.length > 0
    ) {
      const { fields, blocks, other } = postErrorPaths(error);
      for (const [path, message] of Object.entries(fields)) {
        form.setError(FIELD_OF[path as PostErrorField], { type: 'server', message });
      }
      if (blocks.length > 0 || other.length > 0) {
        showProblems({ title, blocks: blockItems(blocks, doc), other });
      }
      return;
    }
    toast.show({ kind: 'error', title: messageFor(error) });
  };

  const onSave = async (mode: SaveMode) => {
    form.clearErrors();
    setProblems(null);
    const result = await save.savePost(mode);
    if (!result.ok && result.stage === 'busy') return;
    if (result.created) setCreated(result.created);
    if (result.ok) {
      if (result.post) {
        setSavedAt(Date.now());
        toast.show({ kind: 'success', title: SAVED_TOAST[mode] });
      }
      return;
    }
    const title = mode === 'publish' ? 'Bài chưa xuất bản được' : 'Bài chưa lưu được';
    switch (result.stage) {
      case 'folder-name':
        form.setError('title', { type: 'server', message: NO_FOLDER_NAME });
        return;
      case 'folder':
        toast.show({ kind: 'error', title: messageFor(result.error) });
        return;
      case 'upload': {
        const { key, message } = result;
        const cover = form.getValues('cover');
        if (cover?.kind === 'local' && cover.image.key === key) {
          form.setError('cover', { type: 'server', message });
          return;
        }
        const block = form
          .getValues('content')
          .blocks.find((b) => b.type === 'image' && localKey(b.data.file) === key);
        showBlockProblem(title, block?.id ?? null, message);
        return;
      }
      case 'missing-image':
        showBlockProblem(title, result.blockId, result.message);
        return;
      case 'save':
        handleWriteError(result.error, title, result.sent.content);
        return;
      case 'publish':
        // Publish checks the stored post: the form is rebased on it, with the same block ids.
        if (result.saved) setSavedAt(Date.now());
        handleWriteError(result.error, title, baseline.initial.content);
        return;
    }
  };

  const onUnpublish = () => {
    if (postId === null) return;
    unpublish.mutate(
      { id: postId, version: baseline.version },
      {
        onSuccess: (dto) => {
          setConfirm(null);
          rebasing.rebaseFromSent(serverValues(dto), structuredClone(baseline.initial));
          toast.show({ kind: 'success', title: 'Đã gỡ bài viết' });
        },
        onError: (error) => {
          setConfirm(null);
          handleWriteError(error, 'Bài chưa gỡ được', baseline.initial.content);
        },
      },
    );
  };

  const onDelete = () => {
    if (postId === null) return;
    remove.mutate(
      { id: postId, version: baseline.version },
      {
        onSuccess: () => {
          setConfirm(null);
          toast.show({ kind: 'success', title: 'Đã xoá bài viết' });
          setLeaving(true);
        },
        onError: (error) => {
          setConfirm(null);
          handleWriteError(error, 'Bài chưa xoá được', baseline.initial.content);
        },
      },
    );
  };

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

  if (gone) return <PostNotFound />;
  const status = current?.status ?? 'draft';
  const writeDenied = readOnly
    ? id === null
      ? 'Bạn không có quyền tạo bài'
      : 'Bạn không có quyền sửa bài'
    : null;
  const { step, uploaded, total } = save.state;
  const postTitle = current?.title.trim() ?? '';
  const named = postTitle === '' ? 'này' : postTitle;
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <div className={styles.barSide}>
          <Link to="/posts" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeft size={16} aria-hidden="true" />
            Bài đăng
          </Link>
          <span className={styles.divider} aria-hidden="true" />
          <span className="lb-label">{postId === null ? 'Bài mới' : 'Sửa bài'}</span>
          <Badge tone={status === 'published' ? 'success' : 'neutral'}>
            {STATUS_LABEL[status]}
          </Badge>
        </div>
        <div className={styles.barSide}>
          {readOnly ? (
            <span className="lb-label">{writeDenied}</span>
          ) : step === 'uploading' ? (
            <span className="lb-label" role="status">
              {`Đang tải ảnh ${String(Math.min(uploaded + 1, total))}/${String(total)}`}
            </span>
          ) : dirty ? (
            <span className="lb-label">Có thay đổi chưa lưu</span>
          ) : savedAt !== null ? (
            <span className="lb-label">{`Đã lưu · ${formatTime(new Date(savedAt).toISOString())}`}</span>
          ) : null}
          <PostActions
            status={status}
            saved={postId !== null}
            dirty={dirty}
            busy={busy}
            running={save.state.mode ?? null}
            writeDenied={writeDenied}
            canPublish={canPublish}
            canDelete={canDelete}
            onSave={(mode) => {
              void onSave(mode);
            }}
            onUnpublish={() => {
              setConfirm('unpublish');
            }}
            onDelete={() => {
              setConfirm('delete');
            }}
          />
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.main}>
          <CoverField
            value={values.cover}
            alt={values.alt}
            readOnly={readOnly}
            canUpload={canUpload}
            canPick={canPick}
            busy={busy}
            error={message('cover')}
            altError={message('alt')}
            onChange={(cover) => {
              set('cover', cover);
            }}
            uploadFolder={postFolderLabel(shownSlug, true)}
            onPickLocal={(file, folder) => {
              set('cover', { kind: 'local', image: local.add(file, folder) });
            }}
            onAltChange={(alt) => {
              set('alt', alt);
            }}
          />
          <div className={styles.titleBlock}>
            <textarea
              ref={titleRef}
              className={styles.title}
              rows={1}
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
          {problems && problems.blocks.length > 0 ? (
            <BlockErrorsBox title={problems.title} items={problems.blocks} onGoTo={focusBlock} />
          ) : null}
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
            canUpload={canUpload}
            canPick={canPick}
            addLocalImage={(file, folder) => validateImageFile(file) ?? local.add(file, folder)}
            editImage={(file) => imageEditor.edit(file, FREE_ASPECT, postFolderLabel(shownSlug))}
            fetchRemoteImage={fetchRemoteImage}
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
                // A server "choose a category" error is stale once the category changes.
                if (key === 'categoryId') form.clearErrors('categoryId');
              }
            }}
          />
        </aside>
      </div>
      {library.picker}
      {imageEditor.dialog}
      <PostErrorsDialog
        open={otherOpen && problems !== null}
        title={problems?.title ?? ''}
        errors={problems?.other ?? []}
        onClose={() => {
          setOtherOpen(false);
        }}
      />
      <ConfirmDialog
        open={confirm === 'unpublish'}
        title={`Gỡ bài ${named}?`}
        body="Bài sẽ không còn hiện trên website. Bạn có thể xuất bản lại sau."
        confirmLabel="Gỡ xuất bản"
        busy={unpublish.isPending}
        onConfirm={onUnpublish}
        onCancel={() => {
          setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={`Xoá bài ${named}?`}
        body="Bài và lịch sử đường dẫn bị xoá hẳn, không lấy lại được."
        confirmLabel="Xoá"
        tone="danger"
        busy={remove.isPending}
        onConfirm={onDelete}
        onCancel={() => {
          setConfirm(null);
        }}
      />
      {guard}
    </div>
  );
}
