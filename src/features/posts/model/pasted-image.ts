/**
 * The `src` of an `<img>` in pasted HTML (an article copied with its pictures). An image inlined as
 * `data:` is read here; a web image is fetched by the server (`POST /media/fetch-remote`: the
 * page's CSP and the other site's CORS keep the browser from loading it); anything else (a
 * `file:///` path from Word, a `blob:` of another page) cannot be reached.
 */

import { datedImageName } from '@/shared/lib/image-name';

export type PastedSource =
  { kind: 'file'; file: File } | { kind: 'remote'; url: string } | { kind: 'unreachable' };

export const PASTED_UNREACHABLE =
  'Không lấy được ảnh này từ nội dung đã dán (ảnh nằm trong máy hoặc ứng dụng nguồn). Hãy tải ảnh lên bằng các nút bên dưới.';

const DATA_URL = /^data:(image\/[\w.+-]+)((?:;[\w-]+=[^;,]*)*)(;base64)?,(.*)$/is;

function fromDataUrl(src: string): File | null {
  const match = DATA_URL.exec(src);
  if (!match) return null;
  const [, type = '', , base64, payload = ''] = match;
  try {
    let bytes: Uint8Array<ArrayBuffer>;
    if (base64) {
      const binary = atob(payload.replace(/\s/g, ''));
      bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(payload));
    }
    const lower = type.toLowerCase();
    return new File([bytes], datedImageName(lower), { type: lower });
  } catch {
    return null;
  }
}

export function readPastedSrc(src: string | null): PastedSource {
  const value = src?.trim() ?? '';
  if (/^data:/i.test(value)) {
    const file = fromDataUrl(value);
    return file ? { kind: 'file', file } : { kind: 'unreachable' };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { kind: 'unreachable' };
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:') return { kind: 'unreachable' };
  return { kind: 'remote', url: url.href };
}
