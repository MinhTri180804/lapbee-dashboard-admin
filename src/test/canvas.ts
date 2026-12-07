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
}
