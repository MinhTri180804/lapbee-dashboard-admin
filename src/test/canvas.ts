/**
 * jsdom has no canvas and no `createImageBitmap`. These fakes let the image editor's export run in
 * tests: every image decodes as 1600 × 900, every canvas shares one 2D context whose `drawImage`
 * is a spy, and `toBlob` returns a 1-byte blob of the asked type — except AVIF, which comes back
 * as PNG, as in a browser that cannot encode it.
 */
import { vi } from 'vitest';

export const FAKE_IMAGE = { width: 1600, height: 900 };

export const canvasContext = {
  drawImage: vi.fn(),
  imageSmoothingEnabled: true,
  imageSmoothingQuality: 'low' as ImageSmoothingQuality,
};

export function installCanvasFakes(): void {
  globalThis.createImageBitmap = vi.fn(() =>
    Promise.resolve({ ...FAKE_IMAGE, close: () => undefined } as ImageBitmap),
  );
  HTMLCanvasElement.prototype.getContext = function getContext() {
    return canvasContext;
  } as unknown as HTMLCanvasElement['getContext'];
  HTMLCanvasElement.prototype.toBlob = function toBlob(cb: BlobCallback, type?: string) {
    const out = type === 'image/avif' || type === undefined ? 'image/png' : type;
    cb(new Blob(['x'], { type: out }));
  };
  // jsdom has no blob urls; a test that counts them sets its own.
  if (typeof URL.createObjectURL !== 'function') URL.createObjectURL = () => 'blob:fake';
  if (typeof URL.revokeObjectURL !== 'function') URL.revokeObjectURL = () => undefined;
}

/** The largest `aspect` area centred in the fake image, as react-easy-crop reports at zoom 1. */
export function fakeCropArea(aspect: number) {
  const { width: w, height: h } = FAKE_IMAGE;
  const width = Math.min(w, Math.round(h * aspect));
  const height = Math.min(h, Math.round(width / aspect));
  return { x: Math.round((w - width) / 2), y: Math.round((h - height) / 2), width, height };
}
