/**
 * ADR 0005: every <style> Editor.js and its tools inject must be allowed by a `'sha256-…'` source
 * in the CSP. This creates the editor with all tools and every block type, hashes the styles it
 * injected and compares them with `EDITOR_STYLE_HASHES` (used by vite.config.ts) and docs/csp.md.
 * On drift it fails with the right list: paste it into src/csp-hashes.ts and docs/csp.md.
 */
import {
  EDITOR_STYLE_HASHES,
  FRAME_SRC,
  STYLE_SRC,
  STYLE_SRC_ATTR,
  STYLE_SRC_ELEM,
} from '@/csp-hashes';
import cspDoc from '../../../../../docs/csp.md?raw';
import type { EditorDoc } from '../../model/blocks';

async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

const ALL_BLOCKS: EditorDoc = {
  blocks: [
    { type: 'paragraph', data: { text: 'a' } },
    { type: 'header', data: { text: 'b', level: 2 } },
    { type: 'list', data: { style: 'ordered', items: [{ content: 'c', meta: {}, items: [] }] } },
    { type: 'code', data: { code: 'd', language: 'plaintext' } },
    { type: 'table', data: { withHeadings: true, content: [['e']] } },
    { type: 'callout', data: { variant: 'info', title: '', message: 'f' } },
    { type: 'quote', data: { text: 'g', caption: '' } },
    {
      type: 'image',
      data: {
        file: { mediaId: 'm', url: 'https://cdn/x.webp', width: 1, height: 1 },
        caption: '',
        withBorder: false,
        stretched: false,
        withBackground: false,
      },
    },
    { type: 'embed', data: { service: 'vimeo', source: 'https://vimeo.com/1', caption: '' } },
    { type: 'delimiter', data: {} },
  ],
};

/**
 * A browser checks a <style> against the CSP when it is inserted, so an element that is inserted
 * empty and filled afterwards (Editor.js does this) needs the hash of the empty string too.
 * Records the text of every <style> at the moment it is put into the document.
 */
function recordInsertedStyles(): { texts: string[]; stop: () => void } {
  const texts: string[] = [];
  const note = (arg: unknown) => {
    if (arg instanceof HTMLStyleElement) texts.push(arg.textContent);
    else if (arg instanceof DocumentFragment) arg.querySelectorAll('style').forEach(note);
  };
  const restore: (() => void)[] = [];
  for (const [proto, name] of [
    [Node.prototype, 'appendChild'],
    [Node.prototype, 'insertBefore'],
    [Element.prototype, 'append'],
    [Element.prototype, 'prepend'],
  ] as const) {
    const original = (proto as unknown as Record<string, (this: Node, ...a: unknown[]) => unknown>)[
      name
    ];
    if (!original) continue;
    Object.defineProperty(proto, name, {
      configurable: true,
      writable: true,
      value(this: Node, ...args: unknown[]) {
        const result = original.apply(this, args);
        args.forEach(note);
        return result;
      },
    });
    restore.push(() => {
      Object.defineProperty(proto, name, { configurable: true, writable: true, value: original });
    });
  }
  return {
    texts,
    stop: () => {
      restore.forEach((r) => {
        r();
      });
    },
  };
}

it('lists the hash of every <style> the editor injects', async () => {
  const before = new Set(document.querySelectorAll('style'));
  const inserted = recordInsertedStyles();
  // Every <style> counts, EMPTY ones too (Editor.js adds one per mount and its hash must be listed).
  // Imported here, not at the top: the tools inject their styles when their module loads.
  const { default: EditorJS } = await import('@editorjs/editorjs');
  const { createEditorConfig } = await import('./editor-config');
  const holder = document.createElement('div');
  document.body.append(holder);
  const editor = new EditorJS(
    createEditorConfig({
      holder,
      data: ALL_BLOCKS,
      readOnly: false,
      callbacks: {
        pickFromLibrary: () => Promise.resolve(null),
        addLocalImage: () => 'x',
        editImage: () => Promise.resolve(null),
        fetchRemoteImage: () => Promise.resolve('x'),
        canUpload: () => true,
        canPick: () => true,
      },
      onChange: () => undefined,
    }),
  );
  await editor.isReady;
  await editor.readOnly.toggle(true);
  await editor.readOnly.toggle(false);

  // Hash the FINAL text of every style element present now (filled in after insertion or empty).
  inserted.stop();
  const injected = Array.from(document.querySelectorAll('style')).filter((s) => !before.has(s));
  const texts = [...injected.map((s) => s.textContent), ...inserted.texts];
  const actual = [...new Set(await Promise.all(texts.map((t) => sha256Base64(t))))].sort();
  editor.destroy();

  expect(actual.length).toBeGreaterThan(0);
  expect(
    actual,
    `Editor.js styles changed. Set EDITOR_STYLE_HASHES in src/csp-hashes.ts and docs/csp.md to:\n${JSON.stringify(actual, null, 2)}`,
  ).toEqual([...EDITOR_STYLE_HASHES].sort());
});

it('documents the same style and frame directives as the preview CSP (docs/csp.md)', () => {
  expect(cspDoc).toContain(`${STYLE_SRC};`);
  expect(cspDoc).toContain(`${STYLE_SRC_ELEM};`);
  expect(STYLE_SRC_ATTR).toBe("style-src-attr 'unsafe-inline'");
  expect(cspDoc).toContain(`${STYLE_SRC_ATTR};`);
  expect(FRAME_SRC).toBe(
    'frame-src https://www.youtube.com https://player.vimeo.com https://codepen.io https://codesandbox.io',
  );
  expect(cspDoc).toContain(`${FRAME_SRC};`);
});
