import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronLeft, ChevronRight, Folder, FolderInput, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { isProblem } from '@/shared/api/errors';
import { useCan } from '@/shared/auth/permissions';
import { applyProblemToForm } from '@/shared/form/apply-problem-to-form';
import { messageFor } from '@/shared/form/error-messages';
import { useRebasingForm } from '@/shared/form/use-rebasing-form';
import {
  Button,
  CharCount,
  ConfirmDialog,
  Dialog,
  IconButton,
  Spinner,
  TextArea,
  TextField,
  useToast,
} from '@/shared/ui';
import { useFolders } from '../hooks/use-folders';
import { useMediaDetail } from '../hooks/use-media-detail';
import { useDeleteMedia, useUpdateMedia, type MediaPatchBody } from '../hooks/use-media-mutations';
import {
  formatMediaMeta,
  USAGE_KIND_LABEL,
  type MediaDetailDto,
  type MediaDto,
} from '../model/adapters';
import { folderPath } from '../model/folder-tree';
import { MoveDialog } from './MoveDialog';
import styles from './MediaDetailDialog.module.css';

const TITLE = 'Chi tiết ảnh';
const NO_UPDATE = 'Bạn không có quyền sửa ảnh';
const NO_DELETE = 'Bạn không có quyền xoá ảnh';
const IN_USE = 'Ảnh đang được dùng, không xoá được.';
const NAME_MAX = 200;
const ALT_MAX = 300;

const schema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length > 0, 'Không được để trống.')
    .refine((v) => v.length <= NAME_MAX, `Tên ảnh tối đa ${String(NAME_MAX)} ký tự.`),
  alt: z.string().max(ALT_MAX, `Văn bản thay thế tối đa ${String(ALT_MAX)} ký tự.`),
});

type Values = z.infer<typeof schema>;

function toValues(dto: { name: string; alt: string }): Values {
  return { name: dto.name, alt: dto.alt };
}

/** Where the open image sits in the grid's loaded list, and how to step to its neighbours. */
export type MediaDetailNav = {
  /** 0-based position in the loaded list. */
  index: number;
  /** Images in the whole list (all pages). */
  total: number;
  /** Null on the first image. */
  prev: (() => void) | null;
  /** Null on the last image of the whole list; on the last loaded one it loads the next page. */
  next: (() => void) | null;
  /** The next page is loading for `next`. */
  loadingNext: boolean;
};

export type MediaDetailDialogProps = {
  id: string;
  /**
   * Bumped by the page when the user's own bulk move included this image: the dialog then
   * adopts the next server version instead of conflicting with the user's own write.
   */
  ownMoves?: number;
  /** Absent when the image is not in the loaded list (a pasted link, an image moved away). */
  nav?: MediaDetailNav | undefined;
  /**
   * The image as the grid's list has it: shown, read-only, while its detail loads, so stepping
   * to another image keeps the same layout instead of a spinner.
   */
  preview?: MediaDto | undefined;
  onClose: () => void;
};

/**
 * The open image (P3-4) in a dialog: the image large on the left; rename, alt, folder, usages on
 * the right; save and delete below both. ‹ › and ←/→ step through the grid's list. Leaving
 * with unsaved name or alt asks first. The dialog stays open across images.
 */
export function MediaDetailDialog({
  id,
  ownMoves = 0,
  nav,
  preview,
  onClose,
}: MediaDetailDialogProps) {
  const [dirty, setDirty] = useState(false);
  /** Where to go once the user drops the unsaved edits. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    // The new image's form reports its own state once it loads.
    setShownId(id);
    setDirty(false);
  }

  const guard = (go: () => void) => () => {
    if (dirty) setLeaving(() => go);
    else go();
  };
  const guardedNav: MediaDetailNav | undefined = nav && {
    ...nav,
    prev: nav.prev && guard(nav.prev),
    next: nav.next && guard(nav.next),
  };

  return (
    <>
      <Dialog open title={TITLE} size="large" onClose={guard(onClose)}>
        <MediaDetail
          key={id}
          id={id}
          ownMoves={ownMoves}
          nav={guardedNav}
          preview={preview}
          onClose={onClose}
          onDirtyChange={setDirty}
        />
      </Dialog>
      <ConfirmDialog
        open={leaving !== null}
        title="Bỏ thay đổi chưa lưu?"
        body="Tên ảnh và văn bản thay thế vừa sửa sẽ không được lưu."
        confirmLabel="Bỏ"
        cancelLabel="Ở lại"
        tone="danger"
        onConfirm={() => {
          const go = leaving;
          setLeaving(null);
          setDirty(false);
          go?.();
        }}
        onCancel={() => {
          setLeaving(null);
        }}
      />
    </>
  );
}

/** One image: its query and delete. Keyed by `id`, so another image starts fresh. */
function MediaDetail({
  id,
  ownMoves,
  nav,
  preview,
  onClose,
  onDirtyChange,
}: {
  id: string;
  ownMoves: number;
  nav: MediaDetailNav | undefined;
  preview: MediaDto | undefined;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const remove = useDeleteMedia();
  const [deleting, setDeleting] = useState(false);
  const detail = useMediaDetail(id, { paused: deleting });

  /**
   * Deletes here, not in the form: the delete removes the detail query, and the form may
   * unmount before the URL drops `id`. The query stays paused until the dialog closes.
   */
  const deleteMedia = (version: number, onFail: (error: Error) => void) => {
    setDeleting(true);
    remove.mutate(
      { id, version },
      {
        onSuccess: () => {
          toast.show({ kind: 'success', title: 'Đã xoá ảnh' });
          onClose();
        },
        onError: (error) => {
          setDeleting(false);
          onFail(error);
        },
      },
    );
  };

  const form = (live: MediaDetailDto, pending: boolean) => (
    <DetailForm
      // The loaded detail opens a fresh form over the preview: its values and version are
      // the ones a save must send.
      key={pending ? 'preview' : 'live'}
      live={live}
      pending={pending}
      ownMoves={ownMoves}
      nav={nav}
      deleting={deleting}
      onDelete={deleteMedia}
      onReload={() => void detail.refetch()}
      onDirtyChange={onDirtyChange}
    />
  );

  if (detail.data !== undefined) return form(detail.data, false);
  if (preview?.id === id && !detail.isError && !deleting) {
    return form({ ...preview, usages: [] }, true);
  }
  return (
    <div className={styles.layout}>
      <Stage nav={nav} disabled={false}>
        {detail.isError ? null : <Spinner />}
      </Stage>
      <div className={styles.info}>
        {detail.isError && (
          <p role="alert" className={styles.state}>
            {isProblem(detail.error, 'NOT_FOUND')
              ? 'Không tìm thấy ảnh này.'
              : 'Không tải được ảnh. Thử lại sau.'}
          </p>
        )}
      </div>
    </div>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * The image area with the ‹ › buttons and the position. ←/→ step too, unless the user is typing
 * or another dialog (move, delete, discard) is open over this one.
 */
function Stage({
  nav,
  disabled,
  children,
}: {
  nav: MediaDetailNav | undefined;
  disabled: boolean;
  children: ReactNode;
}) {
  const prev = disabled ? null : (nav?.prev ?? null);
  const next = disabled || nav?.loadingNext ? null : (nav?.next ?? null);

  useEffect(() => {
    if (!prev && !next) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (isTyping(e.target)) return;
      if (document.querySelectorAll('dialog[open]').length > 1) return;
      const go = e.key === 'ArrowLeft' ? prev : next;
      if (!go) return;
      e.preventDefault();
      go();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [prev, next]);

  return (
    <div className={styles.stage}>
      {children}
      {nav && (
        <>
          <IconButton
            icon={ChevronLeft}
            label="Ảnh trước"
            className={[styles.step, styles.prev].join(' ')}
            disabled={!prev}
            onClick={() => prev?.()}
          />
          <IconButton
            icon={ChevronRight}
            label="Ảnh sau"
            className={[styles.step, styles.next].join(' ')}
            disabled={!next}
            onClick={() => next?.()}
          />
          <span className={styles.position}>
            {`${String(nav.index + 1)} / ${String(Math.max(nav.total, nav.index + 1))}`}
          </span>
        </>
      )}
    </div>
  );
}

function DetailForm({
  live,
  pending,
  ownMoves,
  nav,
  deleting,
  onDelete,
  onReload,
  onDirtyChange,
}: {
  /** The image as the cache holds it now; the form keeps the copy it opened with. */
  live: MediaDetailDto;
  /** `live` is the list's copy while the detail loads: shown read-only, nothing to act on. */
  pending: boolean;
  ownMoves: number;
  nav: MediaDetailNav | undefined;
  deleting: boolean;
  onDelete: (version: number, onFail: (error: Error) => void) => void;
  onReload: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const canUpdate = useCan('media.update');
  const canDelete = useCan('media.delete');
  const { tree } = useFolders();
  const update = useUpdateMedia();

  const form = useForm<Values>({
    defaultValues: toValues(live),
    resolver: zodResolver(schema),
  });
  const { baseline, onConflict, rebaseFromSent, rebaseOnNextVersion } = useRebasingForm({
    form,
    server: { values: toValues(live), version: live.version },
  });
  // Only a bump after the form opened counts; the count it opened with is history.
  const seenMoves = useRef(ownMoves);
  useEffect(() => {
    if (ownMoves === seenMoves.current) return;
    seenMoves.current = ownMoves;
    rebaseOnNextVersion();
  }, [ownMoves, rebaseOnNextVersion]);
  const { register, formState, handleSubmit } = form;
  const { errors, isDirty } = formState;
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);
  const alt = useWatch({ control: form.control, name: 'alt' });

  /** The folder just chosen here, shown until the cache catches up with that version. */
  const [moved, setMoved] = useState<{ folderId: string | null; version: number } | null>(null);
  const folderId = moved && moved.version >= live.version ? moved.folderId : live.folderId;
  const [confirming, setConfirming] = useState(false);
  const [choosingFolder, setChoosingFolder] = useState(false);
  const usagesId = useId();
  const folderLabelId = useId();

  const busy = update.isPending;
  const saving = busy && update.variables.body.folderId === undefined;
  // The folder by name with its parents below, so a nested folder with a long name stays clear.
  const path = folderId === null ? [] : folderPath(tree, folderId);
  const folderName = folderId === null ? 'Gốc thư viện' : (path.at(-1)?.name ?? 'Thư mục');
  const folderParents = path
    .slice(0, -1)
    .map((n) => n.name)
    .join(' / ');

  const onWriteError = (error: Error) => {
    if (isProblem(error, 'VERSION_CONFLICT')) {
      // The global dialog asks to reload; the reload becomes the new baseline.
      onConflict();
    } else if (isProblem(error, 'VALIDATION_FAILED')) {
      applyProblemToForm(error, form.setError, {}, ['name', 'alt']);
    } else {
      toast.show({ kind: 'error', title: messageFor(error) });
    }
  };

  const save = (values: Values) => {
    const initial = baseline.initial;
    const body: MediaPatchBody = { version: baseline.version };
    if (values.name !== initial.name) body.name = values.name;
    if (values.alt !== initial.alt) body.alt = values.alt;
    if (Object.keys(body).length === 1) return;
    const sent = structuredClone(values);
    update.mutate(
      { id: live.id, body },
      {
        onSuccess: (dto) => {
          rebaseFromSent({ values: toValues(dto), version: dto.version }, sent);
          toast.show({ kind: 'success', title: 'Đã lưu ảnh' });
        },
        onError: onWriteError,
      },
    );
  };

  const move = (next: string | null) => {
    setChoosingFolder(false);
    if (next === folderId) return;
    setMoved({ folderId: next, version: Number.MAX_SAFE_INTEGER });
    update.mutate(
      { id: live.id, body: { version: baseline.version, folderId: next } },
      {
        onSuccess: (dto) => {
          setMoved({ folderId: dto.folderId, version: dto.version });
          // Our own write moved the version: rebase so the next save does not conflict with
          // it, keeping the name and alt typed so far.
          rebaseFromSent({ values: toValues(dto), version: dto.version }, baseline.initial);
          toast.show({ kind: 'success', title: 'Đã chuyển ảnh' });
        },
        onError: (error) => {
          setMoved(null);
          onWriteError(error);
        },
      },
    );
  };

  const confirmDelete = () => {
    onDelete(baseline.version, (error) => {
      setConfirming(false);
      if (isProblem(error, 'MEDIA_IN_USE')) {
        toast.show({ kind: 'error', title: IN_USE });
        onReload();
      } else if (isProblem(error, 'VERSION_CONFLICT')) {
        onConflict();
      } else {
        toast.show({ kind: 'error', title: messageFor(error) });
      }
    });
  };

  const used = live.usages.length > 0;
  const deleteTitle = !canDelete ? NO_DELETE : used ? IN_USE : undefined;
  const altText = live.alt || live.name;

  return (
    <>
      <form
        className={styles.layout}
        aria-busy={pending || undefined}
        noValidate
        onSubmit={(e) => {
          void handleSubmit(save)(e);
        }}
      >
        <Stage nav={nav} disabled={busy || deleting}>
          <img className={styles.image} src={live.url} alt={altText} />
        </Stage>
        <div className={styles.info}>
          <div className={styles.head}>
            <h3 className={styles.name}>{live.name}</h3>
            <p className={styles.meta}>{formatMediaMeta(live)}</p>
          </div>
          <TextField
            label="Tên ảnh"
            placeholder="vd. Thay màn hình MacBook"
            readOnly={pending || !canUpdate}
            {...(errors.name?.message ? { error: errors.name.message } : {})}
            {...register('name')}
          />
          <div className={styles.field}>
            <TextArea
              label="Văn bản thay thế"
              placeholder="Mô tả nội dung ảnh cho người không xem được ảnh."
              rows={3}
              hint="Tự điền vào alt khi chèn ảnh vào bài viết."
              readOnly={pending || !canUpdate}
              {...(errors.alt?.message ? { error: errors.alt.message } : {})}
              {...register('alt')}
            />
            <div className={styles.count}>
              <CharCount value={alt} max={ALT_MAX} />
            </div>
          </div>
          {errors.root?.server?.message ? (
            <p role="alert" className={styles.error}>
              {errors.root.server.message}
            </p>
          ) : null}
          <div className={styles.folder} role="group" aria-labelledby={folderLabelId}>
            <span id={folderLabelId} className={styles.folderLabel}>
              Thư mục
            </span>
            <div className={styles.folderRow}>
              <Folder size={16} aria-hidden="true" className={styles.folderIcon} />
              <span className={styles.folderText}>
                <span className={styles.folderName}>{folderName}</span>{' '}
                {folderParents && <span className={styles.folderPath}>{folderParents}</span>}
              </span>
              <Button
                variant="secondary"
                size="sm"
                icon={FolderInput}
                disabled={pending || !canUpdate || busy || deleting}
                title={canUpdate ? undefined : NO_UPDATE}
                onClick={() => {
                  setChoosingFolder(true);
                }}
              >
                Chuyển
              </Button>
            </div>
          </div>

          <section className={styles.usages} aria-labelledby={usagesId}>
            <h4 id={usagesId} className="lb-label">
              Đang dùng ở
            </h4>
            {pending ? (
              <p className={styles.unused}>Đang tải…</p>
            ) : used ? (
              <ul className={styles.usageList}>
                {live.usages.map((u) => (
                  <li key={`${u.kind}:${u.id}`}>
                    {`${USAGE_KIND_LABEL[u.kind] ?? u.source} · ${u.label}`}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.unused}>Chưa được dùng ở đâu.</p>
            )}
          </section>
        </div>

        <div className={styles.actions}>
          <Button
            variant="ghost"
            icon={Trash2}
            className={styles.danger}
            disabled={pending || !canDelete || used || busy}
            title={deleteTitle}
            onClick={() => {
              setConfirming(true);
            }}
          >
            Xoá ảnh
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={pending || !canUpdate || !isDirty || busy || deleting}
            title={canUpdate ? undefined : NO_UPDATE}
          >
            Lưu thay đổi
          </Button>
        </div>
      </form>

      <MoveDialog
        open={choosingFolder}
        title="Chuyển ảnh tới"
        tree={tree}
        movingFolderId={null}
        currentFolderId={folderId}
        onClose={() => {
          setChoosingFolder(false);
        }}
        onConfirm={move}
      />

      <ConfirmDialog
        open={confirming}
        title={`Xoá ảnh ${live.name}?`}
        body="Ảnh bị xoá khỏi thư viện và không lấy lại được."
        confirmLabel="Xoá"
        tone="danger"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => {
          setConfirming(false);
        }}
      />
    </>
  );
}
