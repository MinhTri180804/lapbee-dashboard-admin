import { MoreHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button, IconButton } from '@/shared/ui';
import type { SaveMode } from '../hooks/use-save-post';
import type { PostStatus } from '../model/adapters';
import styles from './PostActions.module.css';

export type PostActionsProps = {
  status: PostStatus;
  /** The post exists on the server ("Xoá bài" needs it). */
  saved: boolean;
  dirty: boolean;
  /** A write is running: every write button is disabled. */
  busy: boolean;
  /** The save run in progress, for its spinner. */
  running: SaveMode | null;
  /** Null when allowed, else the tooltip of the save buttons. */
  writeDenied: string | null;
  canPublish: boolean;
  canDelete: boolean;
  onSave: (mode: SaveMode) => void;
  onUnpublish: () => void;
  onDelete: () => void;
};

const NO_PUBLISH = 'Bạn không có quyền xuất bản bài';
const NO_DELETE = 'Bạn không có quyền xoá bài';

/**
 * The editor header's buttons (P4b-3, D2): a draft has "Lưu nháp" and "Xuất bản", a published
 * post "Lưu" and "Gỡ xuất bản"; "Xoá bài" sits in a menu once the post exists. Missing
 * permissions disable a button with a tooltip.
 */
export function PostActions({
  status,
  saved,
  dirty,
  busy,
  running,
  writeDenied,
  canPublish,
  canDelete,
  onSave,
  onUnpublish,
  onDelete,
}: PostActionsProps) {
  const published = status === 'published';
  const saveMode: SaveMode = published ? 'save' : 'draft';
  // A dirty publish saves first, so it needs the write permission too.
  const publishDenied = !canPublish ? NO_PUBLISH : dirty ? writeDenied : null;
  return (
    <div className={styles.actions}>
      <Button
        variant="secondary"
        size="sm"
        loading={running === saveMode}
        disabled={busy || writeDenied !== null || !dirty}
        title={writeDenied ?? undefined}
        onClick={() => {
          onSave(saveMode);
        }}
      >
        {published ? 'Lưu' : 'Lưu nháp'}
      </Button>
      {published ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy || !canPublish}
          title={canPublish ? undefined : NO_PUBLISH}
          onClick={onUnpublish}
        >
          Gỡ xuất bản
        </Button>
      ) : (
        <Button
          variant="primary"
          size="sm"
          loading={running === 'publish'}
          // A new post with nothing typed has nothing to publish (P4b-2).
          disabled={busy || publishDenied !== null || (!saved && !dirty)}
          title={publishDenied ?? undefined}
          onClick={() => {
            onSave('publish');
          }}
        >
          Xuất bản
        </Button>
      )}
      {saved ? <MoreMenu busy={busy} canDelete={canDelete} onDelete={onDelete} /> : null}
    </div>
  );
}

function MoreMenu({
  busy,
  canDelete,
  onDelete,
}: {
  busy: boolean;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.more}>
      <IconButton
        ref={triggerRef}
        icon={MoreHorizontal}
        label="Thao tác khác"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((v) => !v);
        }}
      />
      {open ? (
        <div id={menuId} role="menu" aria-label="Thao tác khác" className={styles.menu}>
          <button
            type="button"
            role="menuitem"
            className={styles.danger}
            disabled={busy || !canDelete}
            title={canDelete ? undefined : NO_DELETE}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
            Xoá bài
          </button>
        </div>
      ) : null}
    </div>
  );
}
