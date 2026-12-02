/**
 * Inline HTML of Editor.js blocks: the client mirror of the allowed tags and safe href rules of
 * lapbee-backend/src/modules/content/domain/blocks/inline-html.ts (`sanitizeInline`), and markdown
 * for the SEO analyzer. HTML is always parsed into a detached document, never the live one.
 */

/** `/path` (not `//host`, not `/\host`), `#anchor`, `https:`, `mailto:`, `tel:`. */
const SAFE_HREF = /^(?:\/(?![/\\])|#|https:|mailto:|tel:)/i;

/** Elements whose contents are dropped, not only their tags (backend `nonTextTags`). */
const DROPPED = new Set([
  'script',
  'style',
  'textarea',
  'option',
  'noscript',
  'template',
  'iframe',
]);

/** The inline tags the backend keeps (`ALLOWED_TAGS`). */
const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'a', 'mark', 'code', 'br']);

/** Characters a browser ignores inside a URL scheme: controls, whitespace, zero width, line separators. */
function isIgnorableInUrl(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (
    c <= 0x20 ||
    (c >= 0x7f && c <= 0x9f) ||
    (c >= 0x200b && c <= 0x200d) ||
    c === 0x2028 ||
    c === 0x2029 ||
    c === 0xfeff
  );
}

export function safeHref(raw: string): string | null {
  const probe = Array.from(raw)
    .filter((ch) => !isIgnorableInUrl(ch))
    .join('');
  return SAFE_HREF.test(probe) ? raw.trim() : null;
}

function rebuild(node: Node, doc: Document): Node[] {
  if (node.nodeType === Node.TEXT_NODE) return [doc.createTextNode(node.textContent ?? '')];
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const source = node as Element;
  const tag = source.tagName.toLowerCase();
  if (DROPPED.has(tag)) return [];
  const children = Array.from(source.childNodes).flatMap((child) => rebuild(child, doc));
  if (!INLINE_TAGS.has(tag)) return children;
  const el = doc.createElement(tag);
  if (tag === 'a') {
    const raw = source.getAttribute('href');
    const href = raw === null ? null : safeHref(raw);
    if (href !== null) el.setAttribute('href', href);
  }
  el.append(...children);
  return [el];
}

/**
 * `html` rebuilt as nodes of `doc` with only the allowed tags and safe links (the backend's
 * `sanitizeInline`): parsed in a detached document, so nothing in it ever runs.
 */
export function inlineNodes(html: string, doc: Document): Node[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(parsed.body.childNodes).flatMap((node) => rebuild(node, doc));
}

/** What the backend stores for an inline HTML field, as HTML (built in a detached document). */
export function sanitizeInlineHtml(html: string): string {
  const doc = document.implementation.createHTMLDocument('');
  const box = doc.createElement('div');
  box.append(...inlineNodes(html, doc));
  return box.innerHTML;
}

/** Parentheses would end (or confuse) a markdown link target; `%28`/`%29` are the same URL. */
export function markdownHref(href: string): string {
  return href.replace(/\(/g, '%28').replace(/\)/g, '%29');
}

function wrap(mark: string, inner: string): string {
  return inner === '' ? '' : `${mark}${inner}${mark}`;
}

function walk(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/ /g, ' ');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (DROPPED.has(tag)) return '';
  if (tag === 'br') return '\n';
  const inner = Array.from(el.childNodes, walk).join('');
  switch (tag) {
    case 'b':
    case 'strong':
      return wrap('**', inner);
    case 'i':
    case 'em':
      return wrap('*', inner);
    case 's':
      return wrap('~~', inner);
    case 'code':
      return wrap('`', inner);
    case 'a': {
      const raw = el.getAttribute('href');
      const href = raw === null ? null : safeHref(raw);
      return href === null || inner === '' ? inner : `[${inner}](${markdownHref(href)})`;
    }
    default:
      // u, mark and any other tag keep their text.
      return inner;
  }
}

export function inlineToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.body.childNodes, walk).join('');
}
