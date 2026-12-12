/** Names for images that come without a usable one (pasted, or fetched from a link). */

function extension(type: string): string {
  return type.split('/')[1]?.split('+')[0] ?? 'png';
}

/** `anh-dan-<yyyymmddhhmmss>.<ext>`. */
export function datedImageName(type: string): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  return `anh-dan-${stamp}.${extension(type)}`;
}

/** The last segment of the url's path, with the extension of `type`; a dated name without one. */
export function imageNameFromUrl(url: string, type: string): string {
  let base = '';
  try {
    const last = new URL(url).pathname.split('/').pop() ?? '';
    base = decodeURIComponent(last)
      .replace(/\.[^.]*$/, '')
      .trim();
  } catch {
    base = '';
  }
  return base === '' ? datedImageName(type) : `${base}.${extension(type)}`;
}
