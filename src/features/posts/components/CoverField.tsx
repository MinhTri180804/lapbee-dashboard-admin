import { ClipboardPaste, ImageUp, Images } from 'lucide-react';
import { type ClipboardEvent as ReactClipboardEvent, useRef, useState } from 'react';
import {
  COVER_ASPECT,
  MediaPicker,
  useImageEditor,
  validateImageFile,
  type UploadFolder,
} from '@/features/media';
import { imageFromPaste, readClipboardImage } from '@/shared/lib/clipboard-image';
import { Button, TextField } from '@/shared/ui';
import type { CoverValue } from '../model/adapters';
import styles from './CoverField.module.css';

export type CoverFieldProps = {
  value: CoverValue;
  alt: string;
  /** A library pick (`kind: 'media'`) or `null` for `Bỏ ảnh`. */
  onChange: (cover: CoverValue) => void;
  /** A valid file from the computer; the page keeps it local (P4b-13) and makes its preview url. */
  onPickLocal: (file: File, folder: UploadFolder) => void;
  /** The folder a cover from the computer goes to by default, as the image editor shows it. */
  uploadFolder: string;
  onAltChange: (alt: string) => void;
  readOnly: boolean;
  /** `media.upload` and `media.update` (the post's folders), for "Tải ảnh từ máy". */
  canUpload: boolean;
  /** `media.read`, for "Chọn từ thư viện". */
  canPick: boolean;
  /** A save is running: the cover cannot change under it (the alt text can). */
  busy?: boolean;
  /** `coverMediaId` / `alt` errors from the server. */
  error?: string | undefined;
  altError?: string | undefined;
};

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
const NO_UPLOAD = 'Bạn không có quyền tải ảnh lên';
const NO_PICK = 'Bạn không có quyền xem thư viện ảnh';

/**
 * Cover image (P4b-7): three sources (the computer, the clipboard, the library), a 16:9 preview,
 * `Đổi ảnh` and `Bỏ ảnh`, and its alt text.
 */
export function CoverField({
  value,
  alt,
  onChange,
  onPickLocal,
  uploadFolder,
  onAltChange,
  readOnly,
  canUpload,
  canPick,
  busy = false,
  error,
  altError,
}: CoverFieldProps) {
  const locked = readOnly || busy;
  const fileRef = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  // A cover set from outside (a conflict reload, a save) drops the error of an earlier pick.
  const [shownValue, setShownValue] = useState(value);
  if (shownValue !== value) {
    setShownValue(value);
    setFileError(null);
  }
  const showChoices = value === null || choosing;

  const editor = useImageEditor();

  /** The editor crops to 16:9 first; the 10 MB check runs on what it returns. */
  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    if (!canUpload) {
      setFileError(NO_UPLOAD);
      return;
    }
    const edited = await editor.edit(file, COVER_ASPECT, uploadFolder);
    if (edited === null) return;
    const problem = typeof edited === 'string' ? edited : validateImageFile(edited.file);
    setFileError(problem);
    if (problem || typeof edited === 'string') return;
    setChoosing(false);
    onPickLocal(edited.file, edited.folder);
  }

  async function onPasteButton() {
    const file = await readClipboardImage();
    if (typeof file === 'string') setFileError(file);
    else await onFile(file);
  }

  /** Ctrl/⌘+V while the choices show: an image pastes like "Dán ảnh"; text fields keep their own paste. */
  function onPasteKey(e: ReactClipboardEvent<HTMLDivElement>) {
    if (!showChoices || locked) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"]')) return;
    const file = imageFromPaste(e.clipboardData);
    if (!file) return;
    e.preventDefault();
    void onFile(file);
  }

  const choices = (
    <div className={styles.choices}>
      <Button
        variant="secondary"
        size="sm"
        icon={ImageUp}
        disabled={locked || !canUpload}
        title={canUpload ? undefined : NO_UPLOAD}
        onClick={() => fileRef.current?.click()}
      >
        Tải ảnh từ máy
      </Button>
      <Button
        variant="secondary"
        size="sm"
        icon={ClipboardPaste}
        disabled={locked || !canUpload}
        title={canUpload ? 'Hoặc nhấn Ctrl+V (⌘V) khi đang chọn ô ảnh' : NO_UPLOAD}
        onClick={() => {
          void onPasteButton();
        }}
      >
        Dán ảnh
      </Button>
      <Button
        variant="secondary"
        size="sm"
        icon={Images}
        disabled={locked || !canPick}
        title={canPick ? undefined : NO_PICK}
        onClick={() => {
          setPickerOpen(true);
        }}
      >
        Chọn từ thư viện
      </Button>
    </div>
  );

  return (
    <div className={styles.root} onPaste={onPasteKey}>
      <div
        className={styles.frame}
        data-empty={value === null || undefined}
        // Focusable on click (not in the tab order) so Ctrl/⌘+V reaches it.
        tabIndex={showChoices && !locked ? -1 : undefined}
      >
        {value?.kind === 'media' || value?.kind === 'local' ? (
          <img
            className={styles.image}
            src={value.kind === 'media' ? value.url : value.image.previewUrl}
            alt={alt || 'Ảnh bìa'}
          />
        ) : null}
        {value?.kind === 'local' ? <span className={styles.pending}>Chưa tải lên</span> : null}
        {value === null ? (
          <>
            <span className="lb-label">Ảnh bìa · 1600 × 900</span>
            {choices}
          </>
        ) : null}
        {value?.kind === 'missing' ? (
          <p className={styles.missing}>Ảnh không còn trong thư viện.</p>
        ) : null}
      </div>
      {value !== null ? (
        <div className={styles.actions}>
          <span className="lb-label">Ảnh bìa · 1600 × 900</span>
          <div className={styles.buttons}>
            <Button
              variant="ghost"
              size="sm"
              disabled={locked}
              aria-expanded={choosing}
              onClick={() => {
                setChoosing((c) => !c);
              }}
            >
              Đổi ảnh
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={locked}
              onClick={() => {
                setChoosing(false);
                setFileError(null);
                onChange(null);
              }}
            >
              Bỏ ảnh
            </Button>
          </div>
        </div>
      ) : null}
      {value !== null && showChoices ? choices : null}
      <input
        ref={fileRef}
        type="file"
        hidden
        tabIndex={-1}
        accept={ACCEPT}
        aria-label="Tải ảnh từ máy"
        disabled={locked || !canUpload}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {fileError ? (
        <p role="alert" className={styles.error}>
          {fileError}
        </p>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <TextField
        label="Văn bản thay thế cho ảnh bìa"
        placeholder="Văn bản thay thế cho ảnh bìa"
        value={alt}
        maxLength={300}
        disabled={readOnly}
        {...(altError ? { error: altError } : {})}
        onChange={(e) => {
          onAltChange(e.target.value);
        }}
      />
      {pickerOpen ? (
        <MediaPicker
          open
          title="Chọn ảnh bìa"
          allowUpload={false}
          onClose={() => {
            setPickerOpen(false);
          }}
          onPick={(m) => {
            setPickerOpen(false);
            setChoosing(false);
            setFileError(null);
            onChange({ kind: 'media', mediaId: m.id, url: m.url });
          }}
        />
      ) : null}
      {editor.dialog}
    </div>
  );
}
