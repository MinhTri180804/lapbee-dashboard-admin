import { outputType, renameFor, type PixelArea, type Size } from './image-edit';

const QUALITY = 0.9;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('encode failed'));
      },
      type,
      QUALITY,
    );
  });
}

/**
 * The `area` of `file` drawn at `size`, as a new file of the same type and name. A browser that
 * cannot encode AVIF returns another type from `toBlob`: the image is then encoded as WebP and
 * renamed `.webp`. Rejects when the image cannot be decoded or encoded.
 */
export async function exportImage(file: File, area: PixelArea, size: Size): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height);
    const wanted = outputType(file.type);
    let blob = await encode(canvas, wanted);
    if (blob.type !== wanted) blob = await encode(canvas, 'image/webp');
    return new File([blob], renameFor(file.name, blob.type), { type: blob.type });
  } finally {
    bitmap.close();
  }
}
