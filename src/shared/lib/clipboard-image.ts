/**
 * Images from the clipboard, for the "Dán ảnh" buttons and Ctrl/⌘+V. A pasted image carries no
 * useful name ("image.png" at best), so it gets a dated one.
 */

const HINT = 'nhấn Ctrl+V (⌘V trên Mac) khi đang chọn ô ảnh.';
export const CLIPBOARD_UNAVAILABLE = 'Trình duyệt không cho đọc bộ nhớ tạm ở đây. Hãy ' + HINT;
export const CLIPBOARD_DENIED = 'Chưa được phép đọc bộ nhớ tạm. Hãy cho phép, hoặc ' + HINT;
export const CLIPBOARD_NO_IMAGE = 'Bộ nhớ tạm không có ảnh. Hãy sao chép một ảnh rồi thử lại.';

function named(blob: Blob, type: string): File {
  const ext = type.split('/')[1]?.split('+')[0] ?? 'png';
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  return new File([blob], `anh-dan-${stamp}.${ext}`, { type });
}

/** The first image of a paste event's data, or null when it holds none. */
export function imageFromPaste(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of Array.from(data.items)) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
    const file = item.getAsFile();
    if (file) return named(file, file.type);
  }
  return null;
}

/**
 * Reads an image from the clipboard (the button path). The Clipboard API needs a secure context
 * (https or localhost) and the user's permission; either missing gives a message instead.
 */
export async function readClipboardImage(): Promise<File | string> {
  // Typed as always there, but missing outside a secure context.
  const clipboard = (navigator as { clipboard?: Partial<Clipboard> }).clipboard;
  if (typeof clipboard?.read !== 'function') return CLIPBOARD_UNAVAILABLE;
  let items: ClipboardItems;
  try {
    items = await clipboard.read();
  } catch {
    return CLIPBOARD_DENIED;
  }
  for (const item of items) {
    const type = item.types.find((t) => t.startsWith('image/'));
    if (!type) continue;
    try {
      return named(await item.getType(type), type);
    } catch {
      return CLIPBOARD_DENIED;
    }
  }
  return CLIPBOARD_NO_IMAGE;
}
