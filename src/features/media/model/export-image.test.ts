import { describe, expect, it, vi } from 'vitest';
import { canvasContext } from '@/test/canvas';
import { exportImage } from './export-image';

describe('exportImage', () => {
  it('draws the crop at the target size and keeps the type and name', async () => {
    const file = new File(['x'], 'bia.jpg', { type: 'image/jpeg' });
    const out = await exportImage(
      file,
      { x: 10, y: 20, width: 1600, height: 900 },
      { width: 800, height: 450 },
    );
    expect(out).toBeInstanceOf(File);
    expect(out).not.toBe(file);
    expect(out.type).toBe('image/jpeg');
    expect(out.name).toBe('bia.jpg');
    expect(canvasContext.drawImage).toHaveBeenLastCalledWith(
      expect.anything(),
      10,
      20,
      1600,
      900,
      0,
      0,
      800,
      450,
    );
    expect(canvasContext.imageSmoothingQuality).toBe('high');
  });

  it('falls back to webp when avif cannot be encoded', async () => {
    const out = await exportImage(
      new File(['x'], 'a.avif', { type: 'image/avif' }),
      { x: 0, y: 0, width: 100, height: 100 },
      { width: 100, height: 100 },
    );
    expect(out.type).toBe('image/webp');
    expect(out.name).toBe('a.webp');
  });

  it('rejects when the image cannot be decoded', async () => {
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('bad'));
    await expect(
      exportImage(
        new File(['x'], 'x.png', { type: 'image/png' }),
        { x: 0, y: 0, width: 1, height: 1 },
        { width: 1, height: 1 },
      ),
    ).rejects.toThrow();
  });
});
