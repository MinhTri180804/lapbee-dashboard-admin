/**
 * ADR 0005: every <style> Editor.js and its tools inject must be allowed by a `'sha256-…'` source
 * in the CSP. This creates the editor with all tools and every block type, hashes the styles it
 * injected and compares them with `EDITOR_STYLE_HASHES` (used by vite.config.ts) and docs/csp.md.
 * On drift it fails with the right list: paste it into src/csp-hashes.ts and docs/csp.md.
 */
import { EDITOR_STYLE_HASHES, FRAME_SRC, STYLE_SRC } from '@/csp-hashes';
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

it('lists the hash of every <style> the editor injects', async () => {
  const before = new Set(document.querySelectorAll('style'));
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
        canUpload: () => true,
        canPick: () => true,
      },
      onChange: () => undefined,
    }),
  );
  await editor.isReady;
  await editor.readOnly.toggle(true);
  await editor.readOnly.toggle(false);

  const injected = Array.from(document.querySelectorAll('style')).filter((s) => !before.has(s));
  const actual = [
    ...new Set(await Promise.all(injected.map((s) => sha256Base64(s.textContent)))),
  ].sort();
  editor.destroy();

  expect(actual.length).toBeGreaterThan(0);
  expect(
    actual,
    `Editor.js styles changed. Set EDITOR_STYLE_HASHES in src/csp-hashes.ts and docs/csp.md to:\n${JSON.stringify(actual, null, 2)}`,
  ).toEqual([...EDITOR_STYLE_HASHES].sort());
});

it('documents the same style-src and frame-src as the preview CSP (docs/csp.md)', () => {
  expect(cspDoc).toContain(`${STYLE_SRC};`);
  expect(FRAME_SRC).toBe(
    'frame-src https://www.youtube.com https://player.vimeo.com https://codepen.io https://codesandbox.io',
  );
  expect(cspDoc).toContain(`${FRAME_SRC};`);
});
