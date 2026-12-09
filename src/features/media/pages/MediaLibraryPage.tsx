import { CircleDashed, Images, Search, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useCan } from '@/shared/auth/permissions';
import { Button, PageHeader, Spinner, useToast } from '@/shared/ui';
import { FolderActions } from '../components/FolderActions';
import { FolderTree } from '../components/FolderTree';
import { MediaDetailDialog, type MediaDetailNav } from '../components/MediaDetailDialog';
import { MediaGrid } from '../components/MediaGrid';
import { MoveDialog } from '../components/MoveDialog';
import { MAX_SELECTION, SelectionBar } from '../components/SelectionBar';
import { UploadQueue } from '../components/UploadQueue';
import { useFolders } from '../hooks/use-folders';
import { useMoveMedia } from '../hooks/use-media-mutations';
import { usePrefetchMedia } from '../hooks/use-media-detail';
import { useMediaList } from '../hooks/use-media-list';
import { useMediaTotal } from '../hooks/use-media-total';
import { useUploadQueue } from '../hooks/use-upload-queue';
import { ROOT_FOLDER, type MediaListParams } from '../model/adapters';
import { findFolder } from '../model/folder-tree';
import styles from './MediaLibraryPage.module.css';

const DEBOUNCE_MS = 300;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
/** `?view=` for images not used anywhere; the only value that key takes. */
const UNUSED_VIEW_PARAM = 'unused';

/**
 * What the page shows, worked out from the URL (`?q=`, `?view=`, `?folder=`). Not URL values
 * themselves: only `unused` has one, `UNUSED_VIEW_PARAM`.
 */
const VIEWS = { all: 'all', unused: 'unused', folder: 'folder', search: 'search' } as const;
type View = (typeof VIEWS)[keyof typeof VIEWS];

/** P3-1: a search ignores the folder and the view; the unused view ignores the folder. */
function paramsFrom(sp: URLSearchParams): MediaListParams {
  const q = sp.get('q')?.trim() ?? '';
  if (q) return { folder: null, q, used: null };
  if (sp.get('view') === UNUSED_VIEW_PARAM) return { folder: null, q: '', used: false };
  return { folder: sp.get('folder') || null, q: '', used: null };
}

/** Uploads go to the open folder; everywhere else (and `root`) they go to the library root. */
function uploadTarget(params: MediaListParams): string | null {
  return params.folder === ROOT_FOLDER ? null : params.folder;
}

export function MediaLibraryPage() {
  const canUpload = useCan('media.upload');
  const canMove = useCan('media.update');
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const params = paramsFrom(sp);
  const openId = sp.get('id');

  const total = useMediaTotal();
  const unusedTotal = useMediaTotal(false);
  const { tree } = useFolders();
  const list = useMediaList(params);
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const queue = useUploadQueue();
  const fileInput = useRef<HTMLInputElement>(null);
  const move = useMoveMedia();

  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  const [moving, setMoving] = useState(false);
  /** Bumped when our own bulk move included the open image (its version moved). */
  const [ownMoves, setOwnMoves] = useState(0);
  // Only images still in the loaded list count: one deleted or moved away is dropped.
  const selection = useMemo(
    () => new Set(items.filter((m) => checked.has(m.id)).map((m) => m.id)),
    [items, checked],
  );
  // A new folder, view or search starts with nothing checked.
  const scope = `${params.folder ?? ''}|${String(params.used)}|${params.q}`;
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setChecked(new Set());
    setMoving(false);
  }

  const toggleCheck = (id: string) => {
    setChecked(() => {
      const next = new Set(selection);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_SELECTION) next.add(id);
      return next;
    });
  };

  /** The loaded images "Chọn tất cả" checks: in list order, up to the cap. */
  const selectable = items.slice(0, MAX_SELECTION);
  const selectAll = () => {
    setChecked(new Set(selectable.map((m) => m.id)));
  };

  const moveChecked = (target: string | null) => {
    const ids = Array.from(selection);
    move.mutate(
      { ids, folderId: target },
      {
        onSuccess: ({ moved }) => {
          if (openId && ids.includes(openId)) setOwnMoves((n) => n + 1);
          toast.show({ kind: 'success', title: `Đã chuyển ${String(moved)} ảnh` });
          setChecked(new Set());
          setMoving(false);
        },
      },
    );
  };

  const [search, setSearch] = useState(params.q);
  const [shownQ, setShownQ] = useState(params.q);
  if (shownQ !== params.q) {
    // The URL changed under the box (a folder click, Back): follow it. Our own debounced write
    // matches the trimmed box, so the box keeps what the user typed (a trailing space).
    setShownQ(params.q);
    if (search.trim() !== params.q) setSearch(params.q);
  }

  /**
   * Writes the screen's own keys and keeps every other parameter. A new folder, view or search
   * closes the open image: it may not be in the new list.
   */
  const navigate = (keys: { folder?: string; view?: string; q?: string }, replace = false) => {
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of ['folder', 'view', 'q'] as const) {
          const value = keys[key];
          if (value) next.set(key, value);
          else next.delete(key);
        }
        next.delete('id');
        return next;
      },
      { replace },
    );
  };

  useEffect(() => {
    const term = search.trim();
    if (term === params.q) return;
    const t = setTimeout(() => {
      // Entering a search pushes (Back returns to the folder); refining one replaces.
      navigate(term ? { q: term } : {}, params.q !== '');
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
    };
    // `navigate` and `params` change every render; only a new term restarts the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, params.q]);

  const go = (keys: { folder?: string; view?: string }) => {
    setSearch('');
    navigate(keys);
  };

  const open = (id: string) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      next.set('id', id);
      return next;
    });
  };

  /**
   * ‹ › in the dialog: replaces, so Back still closes the dialog instead of walking images.
   * Only from `from`: a late step (after a page load) never reopens a closed or changed image.
   */
  const step = (from: string, to: string) => {
    setSp(
      (prev) => {
        if (prev.get('id') !== from) return prev;
        const next = new URLSearchParams(prev);
        next.set('id', to);
        return next;
      },
      { replace: true },
    );
  };
  /** › on the last loaded image loads the next page, then steps to its first image. */
  const [loadingNext, setLoadingNext] = useState(false);
  const stepPastLoaded = (from: string) => {
    setLoadingNext(true);
    void list.fetchNextPage().then((r) => {
      setLoadingNext(false);
      const all = r.data?.pages.flatMap((p) => p.items) ?? [];
      const to = all[all.findIndex((m) => m.id === from) + 1];
      if (to) step(from, to.id);
    });
  };

  const close = () => {
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('id');
      return next;
    });
  };

  const view: View = params.q
    ? VIEWS.search
    : params.used === false
      ? VIEWS.unused
      : params.folder
        ? VIEWS.folder
        : VIEWS.all;
  const folderName =
    params.folder === ROOT_FOLDER
      ? 'Gốc thư viện'
      : params.folder
        ? (findFolder(tree, params.folder)?.name ?? 'Thư mục')
        : '';
  const heading = (
    {
      all: 'Thư viện',
      unused: 'Chưa dùng',
      folder: folderName,
      search: 'Kết quả tìm kiếm',
    } satisfies Record<View, string>
  )[view];
  const emptyText = (
    {
      all: 'Chưa có ảnh nào.',
      unused: 'Chưa có ảnh nào chưa dùng.',
      folder: 'Thư mục này chưa có ảnh.',
      search: 'Không tìm thấy ảnh nào.',
    } satisfies Record<View, string>
  )[view];

  const listTotal = list.data?.pages[0]?.total;

  const openIndex = openId ? items.findIndex((m) => m.id === openId) : -1;
  const before = items[openIndex - 1];
  const after = items[openIndex + 1];
  usePrefetchMedia(openIndex >= 0 ? [before, after] : []);
  const nav: MediaDetailNav | undefined =
    openId && openIndex >= 0
      ? {
          index: openIndex,
          total: listTotal ?? items.length,
          prev: before
            ? () => {
                step(openId, before.id);
              }
            : null,
          next: after
            ? () => {
                step(openId, after.id);
              }
            : list.hasNextPage
              ? () => {
                  stepPastLoaded(openId);
                }
              : null,
          loadingNext,
        }
      : undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Quản trị · Thư viện ảnh"
        title="Thư viện ảnh"
        description="Tải ảnh lên một lần, dùng lại ở Đội ngũ, Hành trình và Bài đăng. Ảnh đang được dùng không xoá được."
        actions={
          <div className={styles.headerActions}>
            {total !== undefined && <span className="lb-label">{total} ảnh</span>}
            <Button
              variant="primary"
              icon={Upload}
              disabled={!canUpload}
              title={canUpload ? undefined : 'Bạn không có quyền tải ảnh lên'}
              onClick={() => fileInput.current?.click()}
            >
              Tải ảnh lên
            </Button>
            <input
              ref={fileInput}
              type="file"
              hidden
              multiple
              accept={ACCEPT}
              aria-label="Chọn ảnh để tải lên"
              disabled={!canUpload}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (files.length > 0) queue.add(files, uploadTarget(params));
              }}
            />
          </div>
        }
      />

      <div className={styles.layout}>
        <nav className={styles.side} aria-label="Thư mục ảnh">
          <ul className={styles.views}>
            <li>
              <button
                type="button"
                className={styles.view}
                aria-current={view === VIEWS.all || undefined}
                onClick={() => {
                  go({});
                }}
              >
                <Images size={16} aria-hidden="true" />
                <span className={styles.viewName}>Tất cả ảnh</span>{' '}
                <span className={styles.count}>{total}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className={styles.view}
                aria-current={view === VIEWS.unused || undefined}
                onClick={() => {
                  go({ view: UNUSED_VIEW_PARAM });
                }}
              >
                <CircleDashed size={16} aria-hidden="true" />
                <span className={styles.viewName}>Chưa dùng</span>{' '}
                <span className={styles.count}>{unusedTotal}</span>
              </button>
            </li>
          </ul>
          <div className={styles.treeHead}>
            <span className="lb-label">Thư mục</span>
            <span className="lb-label">Tối đa 5 cấp</span>
          </div>
          <FolderTree
            tree={tree}
            selected={view === VIEWS.folder ? params.folder : null}
            onSelect={(id) => {
              go(id ? { folder: id } : {});
            }}
          />
        </nav>

        <section className={styles.main} aria-labelledby="media-heading">
          <div className={styles.toolbar}>
            <div className={styles.titleBlock}>
              <h2 id="media-heading" className={styles.heading}>
                {heading}
              </h2>
              {listTotal !== undefined && <span className="lb-label">{listTotal} ảnh</span>}
            </div>
            <div className={styles.tools}>
              <FolderActions
                tree={tree}
                folder={
                  view === VIEWS.folder && params.folder
                    ? findFolder(tree, params.folder)
                    : undefined
                }
                onSelect={(id) => {
                  go(id ? { folder: id } : {});
                }}
              />
              <label className={styles.search}>
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Tìm trong thư viện"
                  aria-label="Tìm trong thư viện"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                  }}
                />
              </label>
            </div>
          </div>

          <SelectionBar
            count={selection.size}
            canMove={canMove}
            // Only inside a folder (the library root included), never across "Tất cả ảnh".
            canSelectAll={view === VIEWS.folder && items.length > 0}
            allChecked={
              selection.size >= MAX_SELECTION ||
              (selectable.length > 0 && selectable.every((m) => selection.has(m.id)))
            }
            onSelectAll={selectAll}
            onMove={() => {
              setMoving(true);
            }}
            onClear={() => {
              setChecked(new Set());
            }}
          />

          {list.data === undefined ? (
            list.isError ? (
              <p role="alert" className={styles.error}>
                Không tải được thư viện ảnh. Thử lại sau.
              </p>
            ) : (
              <Spinner />
            )
          ) : (
            <MediaGrid
              items={items}
              openId={openId}
              onOpen={open}
              emptyText={emptyText}
              hasMore={list.hasNextPage}
              loadingMore={list.isFetchingNextPage}
              onLoadMore={() => void list.fetchNextPage()}
              checked={selection}
              onToggleCheck={toggleCheck}
              checkable
              checkFull={selection.size >= MAX_SELECTION}
            />
          )}
        </section>
      </div>

      {openId && (
        <MediaDetailDialog
          id={openId}
          ownMoves={ownMoves}
          nav={nav}
          preview={items[openIndex]}
          onClose={close}
        />
      )}

      <MoveDialog
        open={moving}
        title={`Chuyển ${String(selection.size)} ảnh tới`}
        tree={tree}
        movingFolderId={null}
        currentFolderId={
          params.folder ? (params.folder === ROOT_FOLDER ? null : params.folder) : undefined
        }
        onClose={() => {
          setMoving(false);
        }}
        busy={move.isPending}
        onConfirm={moveChecked}
      />

      <UploadQueue items={queue.items} busy={queue.busy} onClose={queue.clearFinished} />
    </div>
  );
}
