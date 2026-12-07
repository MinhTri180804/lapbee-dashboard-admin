const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

/** The type check alone: run before the image editor, which may shrink a file over 10 MB. */
export function validateImageType(file: File): string | null {
  return ACCEPTED_TYPES.includes(file.type) ? null : 'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.';
}

/** Client-side check before an image is kept for upload; null when the file is fine. */
export function validateImageFile(file: File): string | null {
  if (file.size > MAX_BYTES) return 'Ảnh vượt quá 10 MB.';
  return validateImageType(file);
}
