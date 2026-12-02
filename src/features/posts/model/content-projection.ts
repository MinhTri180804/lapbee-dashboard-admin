/**
 * What the backend keeps of a doc (lapbee-backend block-handlers.ts `schema` of each block): only
 * its fields, defaults filled, inline HTML through the same allowlist (`sanitizeInlineHtml`),
 * images by media id and embeds by service and id. Two docs with the same projection are stored
 * the same, so the editor can tell a save the server took as sent from one it changed.
 */
import type { EditorDoc } from './blocks';
import { extractEmbedId } from './embed-services';
import { sanitizeInlineHtml } from './inline-html';
import { EMBED_SERVICES, type EmbedService } from './blocks';

type Data = Record<string, unknown>;
export type ProjectedBlock = { id: string | null; type: string; data: Data };

const COUNTER_TYPES: readonly unknown[] = [
  'numeric',
  'lower-roman',
  'upper-roman',
  'lower-alpha',
  'upper-alpha',
];

function obj(value: unknown): Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Data)
    : {};
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function inline(value: unknown): string {
  return sanitizeInlineHtml(str(value));
}

function bool(value: unknown): boolean {
  return value === true;
}

function listItems(raw: unknown, style: unknown): Data[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => {
    const item = obj(entry);
    return {
      content: inline(item['content']),
      meta: style === 'checklist' ? { checked: obj(item['meta'])['checked'] === true } : {},
      items: listItems(item['items'], style),
    };
  });
}

function listData(d: Data): Data {
  const style = d['style'];
  const out: Data = { style, items: listItems(d['items'], style) };
  if (style === 'ordered') {
    const raw = obj(d['meta']);
    const start = raw['start'];
    const meta: Data = {
      ...(typeof start === 'number' && Number.isInteger(start) ? { start } : {}),
      ...(COUNTER_TYPES.includes(raw['counterType']) ? { counterType: raw['counterType'] } : {}),
    };
    // `meta: {}` and no `meta` are stored alike.
    if (Object.keys(meta).length > 0) out['meta'] = meta;
  }
  return out;
}

function embedData(d: Data): Data {
  const service = d['service'] as EmbedService;
  const known = (EMBED_SERVICES as readonly unknown[]).includes(service);
  const id =
    typeof d['id'] === 'string'
      ? d['id']
      : known
        ? extractEmbedId(service, str(d['source']))
        : null;
  return { service, id, caption: inline(d['caption']) };
}

function projectData(type: string, d: Data): Data {
  switch (type) {
    case 'paragraph':
      return { text: inline(d['text']) };
    case 'header':
      return { text: inline(d['text']), level: d['level'] };
    case 'list':
      return listData(d);
    case 'code':
      return { code: str(d['code']), language: str(d['language'], 'plaintext') };
    case 'table':
      return {
        withHeadings: bool(d['withHeadings']),
        content: Array.isArray(d['content'])
          ? d['content'].map((row: unknown) => (Array.isArray(row) ? row.map(inline) : []))
          : [],
      };
    case 'callout':
      // The title is raw text, not HTML.
      return { variant: d['variant'], title: str(d['title']), message: inline(d['message']) };
    case 'quote':
      return { text: inline(d['text']), caption: inline(d['caption']) };
    case 'image':
      return {
        mediaId: str(obj(d['file'])['mediaId']).toLowerCase(),
        caption: inline(d['caption']),
        withBorder: bool(d['withBorder']),
        stretched: bool(d['stretched']),
        withBackground: bool(d['withBackground']),
      };
    case 'embed':
      return embedData(d);
    case 'delimiter':
      return {};
    default:
      return d;
  }
}

export function projectContent(doc: EditorDoc): ProjectedBlock[] {
  return doc.blocks.map((block) => ({
    id: block.id ?? null,
    type: block.type,
    data: projectData(block.type, obj(block.data)),
  }));
}

/** Whether the backend stores `a` and `b` the same (see `projectContent`). */
export function sameContent(a: EditorDoc, b: EditorDoc): boolean {
  return JSON.stringify(projectContent(a)) === JSON.stringify(projectContent(b));
}
