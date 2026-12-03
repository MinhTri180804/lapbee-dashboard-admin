import { describe, expect, it } from 'vitest';
import type { Block, EditorDoc } from './blocks';
import { projectContent, sameContent } from './content-projection';
import { sanitizeInlineHtml } from './inline-html';

const doc = (blocks: unknown[]): EditorDoc => ({ blocks: blocks as Block[] });

describe('sanitizeInlineHtml', () => {
  it('keeps the allowed tags and safe links only', () => {
    expect(sanitizeInlineHtml('<a href="http://x.test">a</a> <a href="https://x.test">b</a>')).toBe(
      '<a>a</a> <a href="https://x.test">b</a>',
    );
    expect(sanitizeInlineHtml('<span class="c">x</span><b>y</b>')).toBe('x<b>y</b>');
    expect(sanitizeInlineHtml('a<script>alert(1)</script>b<style>p{}</style>')).toBe('ab');
    expect(sanitizeInlineHtml('<i onclick="x()">i</i><br>')).toBe('<i>i</i><br>');
  });
});

describe('projectContent', () => {
  it('keeps only what the backend stores, inline HTML sanitised', () => {
    expect(
      projectContent(
        doc([
          {
            id: 'p',
            type: 'paragraph',
            data: { text: '<span>Xin</span> <script>x</script>chào', extra: 1 },
          },
          { id: 'h', type: 'header', data: { text: 'H', level: 3, anchor: 'h' } },
          { id: 'c', type: 'code', data: { code: '<b>', language: 'bash', theme: 'x' } },
          {
            id: 't',
            type: 'table',
            data: { content: [['<u>a</u>', '<em>b</em>']], stretched: false },
          },
          { id: 'q', type: 'quote', data: { text: 'q', alignment: 'left' } },
          { id: 'k', type: 'callout', data: { variant: 'tip', title: '<b>t</b>', message: 'm' } },
          { id: 'd', type: 'delimiter', data: { any: 1 } },
        ]),
      ),
    ).toEqual([
      { id: 'p', type: 'paragraph', data: { text: 'Xin chào' } },
      { id: 'h', type: 'header', data: { text: 'H', level: 3 } },
      { id: 'c', type: 'code', data: { code: '<b>', language: 'bash' } },
      {
        id: 't',
        type: 'table',
        data: { withHeadings: false, content: [['<u>a</u>', '<em>b</em>']] },
      },
      { id: 'q', type: 'quote', data: { text: 'q', caption: '' } },
      // The callout title is raw text, not HTML.
      { id: 'k', type: 'callout', data: { variant: 'tip', title: '<b>t</b>', message: 'm' } },
      { id: 'd', type: 'delimiter', data: {} },
    ]);
  });

  it('keeps the image media id and flags, the embed service and id', () => {
    expect(
      projectContent(
        doc([
          {
            id: 'i',
            type: 'image',
            data: {
              file: { mediaId: 'ABC', url: 'https://cdn/x.jpg', width: 1, height: 2 },
              caption: 'c',
              stretched: true,
            },
          },
          {
            id: 'e',
            type: 'embed',
            data: { service: 'youtube', source: 'https://youtu.be/dQw4w9WgXcQ', caption: '' },
          },
          {
            id: 'e2',
            type: 'embed',
            data: {
              service: 'youtube',
              source: 'x',
              id: 'dQw4w9WgXcQ',
              embed: 'e',
              width: 1,
              caption: '',
            },
          },
        ]),
      ),
    ).toEqual([
      {
        id: 'i',
        type: 'image',
        data: {
          mediaId: 'abc',
          caption: 'c',
          withBorder: false,
          stretched: true,
          withBackground: false,
        },
      },
      { id: 'e', type: 'embed', data: { service: 'youtube', id: 'dQw4w9WgXcQ', caption: '' } },
      { id: 'e2', type: 'embed', data: { service: 'youtube', id: 'dQw4w9WgXcQ', caption: '' } },
    ]);
  });

  it('projects lists recursively; an empty or missing meta is the same', () => {
    const items = [
      {
        content: '<a href="javascript:x">a</a>',
        meta: { checked: true },
        items: [{ content: 'b', meta: {}, items: [] }],
      },
    ];
    expect(
      projectContent(
        doc([{ id: 'l', type: 'list', data: { style: 'unordered', meta: {}, items } }]),
      ),
    ).toEqual([
      {
        id: 'l',
        type: 'list',
        data: {
          style: 'unordered',
          items: [
            { content: '<a>a</a>', meta: {}, items: [{ content: 'b', meta: {}, items: [] }] },
          ],
        },
      },
    ]);
    expect(
      sameContent(
        doc([{ id: 'l', type: 'list', data: { style: 'ordered', meta: {}, items: [] } }]),
        doc([{ id: 'l', type: 'list', data: { style: 'ordered', items: [] } }]),
      ),
    ).toBe(true);
    expect(
      projectContent(
        doc([
          {
            id: 'o',
            type: 'list',
            data: {
              style: 'ordered',
              meta: { start: 3, counterType: 'upper-roman', x: 1 },
              items: [],
            },
          },
          {
            id: 'k',
            type: 'list',
            data: { style: 'checklist', items: [{ content: 'x', meta: {}, items: [] }] },
          },
        ]),
      ),
    ).toEqual([
      {
        id: 'o',
        type: 'list',
        data: { style: 'ordered', meta: { start: 3, counterType: 'upper-roman' }, items: [] },
      },
      {
        id: 'k',
        type: 'list',
        data: {
          style: 'checklist',
          items: [{ content: 'x', meta: { checked: false }, items: [] }],
        },
      },
    ]);
  });

  it('tells a sanitised server copy apart from what was sent, and an echo equal', () => {
    const sent = doc([
      { id: 'p', type: 'paragraph', data: { text: '<a href="http://x">a</a>"q"' } },
    ]);
    const echo = doc([{ id: 'p', type: 'paragraph', data: { text: '<a>a</a>&quot;q&quot;' } }]);
    expect(sameContent(sent, echo)).toBe(true);
    const changed = doc([{ id: 'p', type: 'paragraph', data: { text: 'khác' } }]);
    expect(sameContent(sent, changed)).toBe(false);
  });
});
