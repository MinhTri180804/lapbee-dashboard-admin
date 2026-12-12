import { useCallback, useId, useState } from 'react';
import Cropper, { type Area, type MediaSize } from 'react-easy-crop';
// Styles from the CSS file, not a runtime <style> tag: the CSP allows no new style hashes.
import 'react-easy-crop/react-easy-crop.css';
import { useCan } from '@/shared/auth/permissions';
import { Button, Dialog } from '@/shared/ui';
import { useFolders } from '../hooks/use-folders';
import { folderPath } from '../model/folder-tree';
import type { UploadFolder } from '../model/upload-folder';
import { MoveDialog } from './MoveDialog';
import { exportImage } from '../model/export-image';
import {
  aspectLabel,
  defaultSize,
  isUnchanged,
  SIZE_CHOICES,
  SIZE_LABEL,
  sizeEnabled,
  targetSize,
  type AspectChoice,
  type CropAspect,
  type PixelArea,
  type Size,
  type SizeChoice,
} from '../model/image-edit';
import styles from './ImageEditDialog.module.css';

export type ImageEditDialogProps = {
  file: File;
  /** A `blob:` url of `file`, owned (made and revoked) by the caller. */
  src: string;
  aspect: CropAspect;
  /** Where the image is saved unless another folder is chosen, as shown on the Lưu vào line. */
  defaultFolder: string;
  /** The edited file (or `file` itself when nothing was changed) and the folder chosen, if any. */
  onDone: (file: File, folder: UploadFolder) => void;
  onCancel: () => void;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/**
 * Crop (drag, zoom, frame) and resize an image from the computer before it is kept or uploaded.
 * `Tự do` keeps the image's own ratio: the crop then only zooms into it.
 */
export function ImageEditDialog({
  file,
  src,
  aspect,
  defaultFolder,
  onDone,
  onCancel,
}: ImageEditDialogProps) {
  const name = useId();
  const canRead = useCan('media.read');
  const [choosing, setChoosing] = useState(false);
  const [folder, setFolder] = useState<UploadFolder>(null);
  const { tree } = useFolders(canRead);
  const locked = 'locked' in aspect ? aspect.locked : null;
  const [frame, setFrame] = useState<AspectChoice>(
    locked ?? ('initial' in aspect ? aspect.initial : 'free'),
  );
  const [natural, setNatural] = useState<Size | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [area, setArea] = useState<PixelArea | null>(null);
  // The user's pick; a pick the crop no longer allows falls back to the default.
  const [picked, setPicked] = useState<SizeChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ratio = frame === 'free' ? (natural ? natural.width / natural.height : 1) : frame;
  const size: SizeChoice | null = area
    ? picked !== null && sizeEnabled(area, picked)
      ? picked
      : defaultSize(area)
    : null;
  const result = area && size ? targetSize(area, size) : null;

  const onMediaLoaded = useCallback((m: MediaSize) => {
    setNatural({ width: m.naturalWidth, height: m.naturalHeight });
  }, []);
  const onCropComplete = useCallback((_: Area, px: Area) => {
    setArea(px);
  }, []);

  async function done() {
    if (!area || !natural || !size || !result) return;
    if (isUnchanged(area, natural, size)) {
      onDone(file, folder);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDone(await exportImage(file, area, result), folder);
    } catch {
      setError('Không xử lý được ảnh này.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      title="Chỉnh ảnh"
      size="wide"
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            Huỷ
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!result || busy}
            onClick={() => {
              void done();
            }}
          >
            Dùng ảnh này
          </Button>
        </>
      }
    >
      <div className={styles.stage}>
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          aspect={ratio}
          showGrid
          disableAutomaticStylesInjection
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onMediaLoaded={onMediaLoaded}
          onCropComplete={onCropComplete}
          mediaProps={{
            onError: () => {
              setError('Không đọc được ảnh này.');
            },
          }}
        />
      </div>
      <div className={styles.controls}>
        <label className={styles.zoom}>
          <span>Thu phóng</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => {
              setZoom(Number(e.target.value));
            }}
          />
        </label>
        {locked === null && 'choices' in aspect && (
          <fieldset className={styles.group}>
            <legend>Khung</legend>
            {aspect.choices.map((choice) => (
              <label key={String(choice)} className={styles.option}>
                <input
                  type="radio"
                  name={`${name}-frame`}
                  checked={frame === choice}
                  onChange={() => {
                    setFrame(choice);
                    setZoom(MIN_ZOOM);
                    setCrop({ x: 0, y: 0 });
                  }}
                />
                {aspectLabel(choice)}
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className={styles.group}>
          <legend>Cỡ ảnh</legend>
          {SIZE_CHOICES.map((choice) => (
            <label key={String(choice)} className={styles.option}>
              <input
                type="radio"
                name={`${name}-size`}
                checked={size === choice}
                disabled={!area || !sizeEnabled(area, choice)}
                onChange={() => {
                  setPicked(choice);
                }}
              />
              {SIZE_LABEL[choice]}
            </label>
          ))}
        </fieldset>
        {result && (
          <p className={styles.result}>
            Kết quả: {result.width} × {result.height} px
          </p>
        )}
        <div className={styles.dest}>
          <span>
            {folder ? `Lưu vào: ${folder.label}` : `Lưu vào: ${defaultFolder} (mặc định)`}
          </span>
          {canRead && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setChoosing(true);
              }}
            >
              Đổi thư mục
            </Button>
          )}
          {folder && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFolder(null);
              }}
            >
              Dùng thư mục mặc định
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </div>
      <MoveDialog
        open={choosing}
        title="Chọn thư mục lưu"
        confirmLabel="Chọn"
        allowRoot={false}
        tree={tree}
        movingFolderId={null}
        currentFolderId={folder?.id}
        onClose={() => {
          setChoosing(false);
        }}
        onConfirm={(id) => {
          if (id !== null) {
            const label = folderPath(tree, id)
              .map((node) => node.name)
              .join(' / ');
            setFolder({ id, label });
          }
          setChoosing(false);
        }}
      />
    </Dialog>
  );
}
