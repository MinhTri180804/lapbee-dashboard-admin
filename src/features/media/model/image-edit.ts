/**
 * Pure math of the image editor (crop before upload): output size presets, frame choices and
 * the output file type. The canvas work lives in `export-image.ts`.
 */

/** `free` keeps the image's own ratio; a number is width / height. */
export type AspectChoice = 'free' | number;

/** A frame the place of use fixes (`locked`), or choices the user picks from. */
export type CropAspect = { locked: number } | { choices: AspectChoice[]; initial: AspectChoice };

/** Long edge in pixels, or the crop as it is. */
export type SizeChoice = 1920 | 1280 | 800 | 'original';

export type Size = { width: number; height: number };
export type PixelArea = Size & { x: number; y: number };

export const SIZE_CHOICES: readonly SizeChoice[] = [1920, 1280, 800, 'original'];

export const SIZE_LABEL: Record<SizeChoice, string> = {
  1920: 'Lớn · 1920',
  1280: 'Vừa · 1280',
  800: 'Nhỏ · 800',
  original: 'Giữ gốc',
};

/** Post cover: 16:9, as the cover preview. */
export const COVER_ASPECT: CropAspect = { locked: 16 / 9 };
/** Team portrait: 4:5, as the team grid. */
export const PORTRAIT_ASPECT: CropAspect = { locked: 4 / 5 };
/** Content and timeline images: free by default. */
export const FREE_ASPECT: CropAspect = {
  choices: ['free', 16 / 9, 4 / 3, 1, 4 / 5],
  initial: 'free',
};

const ASPECT_LABELS: [number, string][] = [
  [16 / 9, '16:9'],
  [4 / 3, '4:3'],
  [1, '1:1'],
  [4 / 5, '4:5'],
];

export function aspectLabel(a: AspectChoice): string {
  if (a === 'free') return 'Tự do';
  const known = ASPECT_LABELS.find(([r]) => Math.abs(r - a) < 1e-6);
  return known ? known[1] : a.toFixed(2);
}

function longEdge(s: Size): number {
  return Math.max(s.width, s.height);
}

/** A preset larger than the crop would upscale it, so it is off; `original` is always on. */
export function sizeEnabled(area: Size, size: SizeChoice): boolean {
  return size === 'original' || size <= longEdge(area);
}

export function defaultSize(area: Size): SizeChoice {
  return longEdge(area) > 1920 ? 1920 : 'original';
}

/** The output size: the long edge brought down to the preset, never up; at least 1px each way. */
export function targetSize(area: Size, size: SizeChoice): Size {
  const scale = size === 'original' ? 1 : Math.min(1, size / longEdge(area));
  return {
    width: Math.max(1, Math.round(area.width * scale)),
    height: Math.max(1, Math.round(area.height * scale)),
  };
}

/** The cropper rounds its pixel area, so up to 1px off still counts as the whole image. */
const TOLERANCE = 1;

/**
 * Nothing to do: the original file is used as it is (no re-encoding). The frame does not matter: a
 * frame that covers the whole image at its own size (a fitting locked frame, or free) changes
 * nothing.
 */
export function isUnchanged(area: PixelArea, natural: Size, size: SizeChoice): boolean {
  return (
    size === 'original' &&
    Math.abs(area.x) <= TOLERANCE &&
    Math.abs(area.y) <= TOLERANCE &&
    Math.abs(area.width - natural.width) <= TOLERANCE &&
    Math.abs(area.height - natural.height) <= TOLERANCE
  );
}

/** The type to encode to: the input's own (`export-image` falls back to WebP for AVIF). */
export function outputType(inputType: string): string {
  return inputType;
}

const EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/avif': ['avif'],
};

/** The file name with an extension that matches `type` (kept when it already does). */
export function renameFor(name: string, type: string): string {
  const exts = EXTENSIONS[type];
  if (!exts) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  return exts.includes(ext) ? name : `${base}.${exts[0] ?? ''}`;
}
