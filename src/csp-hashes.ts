/**
 * CSP sources the post editor needs (ADR 0005). vite.config.ts builds the preview CSP from these;
 * docs/csp.md must list the same `style-src`, `style-src-elem`, `style-src-attr` and `frame-src`. Both are checked by
 * src/features/posts/components/editor/csp-hashes.test.ts, which recomputes the hashes.
 */

/**
 * sha256 (base64) of every <style> element Editor.js 2.31.7 and its official tools inject at
 * runtime. When Editor.js or a tool is upgraded the test fails and prints the new list.
 */
export const EDITOR_STYLE_HASHES: readonly string[] = [
  '0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo=', // editorjs: #editor-js-styles
  'FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI=', // editorjs: #codex-tooltips-style
  'jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc=', // editorjs: codex-notifier
  'XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs=', // editorjs: .ce-hint
  '3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg=', // editorjs: paragraph
  'VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg=', // @editorjs/header
  'rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k=', // @editorjs/list
  'B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q=', // @editorjs/table
  '/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw=', // @editorjs/quote
  'yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI=', // @editorjs/delimiter
  '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=', // the EMPTY <style> Editor.js inserts before filling it
];

/** Origins of the four embed services the preview iframe loads (embed-services.ts). */
export const EMBED_FRAME_SOURCES: readonly string[] = [
  'https://www.youtube.com',
  'https://player.vimeo.com',
  'https://codepen.io',
  'https://codesandbox.io',
];

const STYLE_SOURCES = ["'self'", ...EDITOR_STYLE_HASHES.map((h) => `'sha256-${h}'`)].join(' ');

/** `style-src`: bundle CSS plus the Editor.js styles above; the fallback for old browsers. */
export const STYLE_SRC = `style-src ${STYLE_SOURCES}`;

/** `style-src-elem`: <style> and <link> elements stay locked to 'self' and the hashes. */
export const STYLE_SRC_ELEM = `style-src-elem ${STYLE_SOURCES}`;

/** `style-src-attr`: Editor.js sets inline `style=""` attributes (ADR 0005, amendment 02.12.2026). */
export const STYLE_SRC_ATTR = "style-src-attr 'unsafe-inline'";

/** The `frame-src` directive for the embed block. */
export const FRAME_SRC = ['frame-src', ...EMBED_FRAME_SOURCES].join(' ');
