import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronUp, Folder, Images, Upload } from 'lucide-react';
import { useCan } from '@/shared/auth/permissions';
import { Button, Dialog, Spinner, TextField } from '@/shared/ui';
import { useMediaQuery } from '@/shared/ui/use-media-query';
import { useFolders } from '../hooks/use-folders';
import { useMediaList } from '../hooks/use-media-list';
import { FolderTree } from './FolderTree';
import { folderPath } from '../model/folder-tree';
import { useImageEditor } from '../hooks/use-image-editor';
import { useUploadMedia } from '../hooks/use-upload-media';
import type { CropAspect } from '../model/image-edit';
import { toMediaThumb, uploadErrorText, type MediaThumb } from '../model/adapters';
import { useMediaWriters } from '../model/media-writers';
import styles from './MediaPicker.module.css';

export type MediaPickerProps = {
  open: boolean;
  onClose: () => void;
  onPick: (m: MediaThumb) => void;
  title?: string;
  /** Library-only mode when false: the upload control is not rendered. Default true. */
  allowUpload?: boolean;
  /** Opens the image editor on this frame before an upload; without it the file goes as it is. */
  crop?: CropAspect;
  /**
   * The default folder path of an upload (the editor can choose another), whatever folder is open;
   * missing folders are created. Without it uploads go to the open folder.
   */
  uploadTo?: string[];
};

const DEBOUNCE_MS = 300;
/** On a phone the folder tree folds into a toggle above the grid. */
const PHONE_QUERY = '(max-width: 560px)';

export function MediaPicker({
  open,
  onClose,
  onPick,
  title = 'Chọn ảnh',
  allowUpload = true,
  crop,
  uploadTo,
}: MediaPickerProps) {
  const canRead = useCan('media.read');
  const canUpload = useCan('media.upload');
  const phone = useMediaQuery(PHONE_QUERY);
  const foldersId = useId();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [resolving, setResolving] = useState(false);

  // Everything starts fresh each time the picker opens or closes.
  const [shownOpen, setShownOpen] = useState(open);
  if (shownOpen !== open) {
    setShownOpen(open);
    setSearch('');
    setQ('');
    setFolder(null);
    setFoldersOpen(false);
    setSelectedId(null);
    setUploadError(null);
  }

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [search]);

  const { tree } = useFolders(open && canRead);
  // A search covers the whole library: it ignores the folder and shows none selected.
  const activeFolder = q ? null : folder;
  const list = useMediaList({ folder: activeFolder, q, used: null }, open && canRead);
  const upload = useUploadMedia();
  const writers = useMediaWriters();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  // The library page's copy for each state.
  const emptyText = q
    ? 'Không tìm thấy ảnh nào.'
    : activeFolder
      ? 'Thư mục này chưa có ảnh.'
      : 'Chưa có ảnh nào.';

  function chooseFolder(id: string | null) {
    setFolder(id);
    setFoldersOpen(false);
    setSearch('');
    setQ('');
  }

  const path = activeFolder ? folderPath(tree, activeFolder) : [];
  const current = path.at(-1);
  const parents = path
    .slice(0, -1)
    .map((n) => n.name)
    .join(' / ');

  const folderNav = (
    <nav className={styles.side} aria-label="Thư mục" id={foldersId}>
      <button
        type="button"
        className={styles.all}
        aria-current={activeFolder === null || undefined}
        onClick={() => {
          chooseFolder(null);
        }}
      >
        <Images size={16} aria-hidden="true" />
        <span>Tất cả ảnh</span>
      </button>
      <FolderTree tree={tree} selected={activeFolder} compact onSelect={chooseFolder} />
    </nav>
  );

  function pick(thumb: MediaThumb) {
    setSelectedId(thumb.id);
    onPick(thumb);
  }

  const editor = useImageEditor();

  async function onFile(picked: File | undefined) {
    if (!picked) return;
    setUploadError(null);
    const defaultLabel =
      uploadTo?.join(' / ') ?? (path.map((node) => node.name).join(' / ') || 'Gốc thư viện');
    const edited = crop ? await editor.edit(picked, crop, defaultLabel) : picked;
    if (edited === null) return;
    if (typeof edited === 'string') {
      setUploadError(edited);
      return;
    }
    const { file, folder: chosen } =
      edited instanceof File ? { file: edited, folder: null } : edited;
    let folderId = chosen?.id ?? activeFolder;
    if (!chosen && uploadTo) {
      setResolving(true);
      try {
        folderId = await writers.ensureFolderPath(uploadTo);
      } catch (e) {
        setUploadError(uploadErrorText(e));
        return;
      } finally {
        setResolving(false);
      }
    }
    upload.mutate(
      { file, folderId },
      {
        onSuccess: (created) => {
          pick(toMediaThumb(created));
        },
        onError: (e) => {
          setUploadError(uploadErrorText(e));
        },
      },
    );
  }

  return (
    <Dialog open={open} title={title} onClose={onClose} size="full">
      {!canRead ? (
        <p>Bạn không có quyền xem thư viện ảnh.</p>
      ) : (
        <div className={styles.layout}>
          {!phone && folderNav}
          <div className={styles.body}>
            {phone && (
              <div className={styles.folders}>
                <button
                  type="button"
                  className={styles.folderToggle}
                  aria-expanded={foldersOpen}
                  aria-controls={foldersId}
                  onClick={() => {
                    setFoldersOpen((v) => !v);
                  }}
                >
                  {current ? (
                    <Folder size={16} aria-hidden="true" />
                  ) : (
                    <Images size={16} aria-hidden="true" />
                  )}
                  <span className={styles.folderText}>
                    <span className={styles.folderName}>{current?.name ?? 'Tất cả ảnh'}</span>{' '}
                    {parents && <span className={styles.folderPath}>{parents}</span>}
                  </span>
                  {foldersOpen ? (
                    <ChevronUp size={16} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={16} aria-hidden="true" />
                  )}
                </button>
                {foldersOpen && folderNav}
              </div>
            )}
            <div className={styles.toolbar}>
              <TextField
                label="Tìm trong thư viện"
                placeholder="Tìm theo tên ảnh"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
              />
              {allowUpload && (
                <label
                  className={styles.upload}
                  data-disabled={!canUpload || undefined}
                  title={canUpload ? undefined : 'Bạn không có quyền tải ảnh lên'}
                >
                  <Upload size={16} aria-hidden="true" />
                  <span>Tải ảnh lên</span>
                  <input
                    type="file"
                    className={styles.file}
                    aria-label="Tải ảnh lên"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={!canUpload || upload.isPending || resolving}
                    onChange={(e) => {
                      void onFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
            {uploadError && (
              <p role="alert" className={styles.error}>
                {uploadError}
              </p>
            )}
            <div className={styles.scroll}>
              {list.isPending && <Spinner />}
              {list.isError && <p className={styles.error}>Không tải được thư viện ảnh.</p>}
              {list.isSuccess && items.length === 0 && <p>{emptyText}</p>}
              <ul className={styles.grid}>
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.cell}
                      data-selected={item.id === selectedId || undefined}
                      aria-pressed={item.id === selectedId}
                      onClick={() => {
                        pick(toMediaThumb(item));
                      }}
                    >
                      <img src={item.thumbUrl} alt={item.alt || item.name} loading="lazy" />
                    </button>
                  </li>
                ))}
              </ul>
              {list.hasNextPage && (
                <Button
                  variant="secondary"
                  loading={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  Tải thêm
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      {editor.dialog}
    </Dialog>
  );
}
