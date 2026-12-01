/**
 * DOM helpers for the hand-written Editor.js tools (plain classes, no React). Text only goes in
 * through `textContent` or `value`; inline HTML only through `setInlineHtml`, which rebuilds the
 * allowed tags itself and never assigns `innerHTML` on the live document.
 */
import type { SanitizerConfig } from '@editorjs/editorjs';
import { safeHref } from '../../../model/inline-html';
import styles from './tools.module.css';

/** A class of tools.module.css (the name itself when the module is not processed, as in tests). */
export function cls(name: string): string {
  return styles[name] ?? name;
}

type Props = {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
};

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { className, text, attrs }: Props = {},
  children: Node[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className !== undefined) el.className = cls(className);
  if (text !== undefined) el.textContent = text;
  for (const [name, value] of Object.entries(attrs ?? {})) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

export function button(
  label: string,
  onClick: () => void,
  className = 'button',
): HTMLButtonElement {
  const el = h('button', { className, text: label, attrs: { type: 'button' } });
  el.addEventListener('click', onClick);
  return el;
}

/** The inline tags the backend keeps (lapbee-backend inline-html.ts `ALLOWED_TAGS`). */
const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'a', 'mark', 'code', 'br']);

/** Elements dropped with their contents (backend `nonTextTags`). */
const DROPPED = new Set([
  'script',
  'style',
  'textarea',
  'option',
  'noscript',
  'template',
  'iframe',
]);

/** Editor.js sanitizer rules for an inline HTML field: the same tags, `href` only on links. */
export const INLINE_SANITIZE: SanitizerConfig = {
  b: true,
  strong: true,
  i: true,
  em: true,
  u: true,
  s: true,
  mark: true,
  code: true,
  br: true,
  a: { href: true },
};

/**
 * A block tool's per-field sanitizer rules as Editor.js applies them: `true` keeps the field as it
 * is (raw text, URLs, objects), a config cleans it as HTML. Its typings only know the config form.
 */
export type FieldSanitize = Record<string, SanitizerConfig>;

export function fieldSanitize(rules: Record<string, true | SanitizerConfig>): FieldSanitize {
  return rules as FieldSanitize;
}

function rebuild(node: Node): Node[] {
  if (node.nodeType === Node.TEXT_NODE) return [document.createTextNode(node.textContent ?? '')];
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const source = node as Element;
  const tag = source.tagName.toLowerCase();
  if (DROPPED.has(tag)) return [];
  const children = Array.from(source.childNodes).flatMap(rebuild);
  if (!INLINE_TAGS.has(tag)) return children;
  const el = document.createElement(tag);
  if (tag === 'a') {
    const raw = source.getAttribute('href');
    const href = raw === null ? null : safeHref(raw);
    if (href !== null) el.setAttribute('href', href);
  }
  el.append(...children);
  return [el];
}

/**
 * Fills `target` with inline HTML (block data from the backend or Editor.js): parsed in a detached
 * document, then only the allowed tags and safe links are recreated, so no attribute or element
 * outside the backend's list ever reaches the page.
 */
export function setInlineHtml(target: HTMLElement, html: string): void {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  target.replaceChildren(...Array.from(parsed.body.childNodes).flatMap(rebuild));
}

/** A contenteditable inline HTML field (captions, callout message). */
export function inlineField(
  html: string,
  { label, placeholder, readOnly }: { label: string; placeholder: string; readOnly: boolean },
): HTMLDivElement {
  const el = h('div', {
    className: 'inline',
    attrs: {
      role: 'textbox',
      'aria-label': label,
      'aria-multiline': 'true',
      'data-placeholder': placeholder,
      contenteditable: readOnly ? 'false' : 'true',
    },
  });
  setInlineHtml(el, html);
  return el;
}
