/**
 * Copied from lapbee-backend/src/modules/content/domain/blocks/embed-services.ts (the id regexes,
 * hosts and embed URLs), so the editor accepts exactly the links the backend will.
 */
import { EMBED_SERVICES, type EmbedService } from './blocks';

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const DIGITS = /^[0-9]{1,20}$/;
const CP_USER = /^[A-Za-z0-9_-]{1,50}$/;
const CP_SLUG = /^[A-Za-z0-9]{1,20}$/;
const CS_ID = /^[A-Za-z0-9-]{1,100}$/;

function parseHttps(source: string, hosts: readonly string[]): URL | null {
  let url: URL;
  try {
    url = new URL(source.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') {
    return null;
  }
  return hosts.includes(url.hostname.toLowerCase()) ? url : null;
}

function segments(url: URL): string[] {
  return url.pathname.replace(/^\/+|\/+$/g, '').split('/');
}

function youtube(source: string): string | null {
  const url = parseHttps(source, ['youtube.com', 'www.youtube.com', 'youtu.be', 'www.youtu.be']);
  if (url === null) return null;
  const seg = segments(url);
  let id: string | undefined;
  if (url.hostname.endsWith('youtu.be')) {
    if (seg.length === 1) id = seg[0];
  } else if (seg.length === 1 && seg[0] === 'watch') {
    id = url.searchParams.get('v') ?? undefined;
  } else if (seg.length === 2 && seg[0] === 'embed') {
    id = seg[1];
  }
  return id !== undefined && YT_ID.test(id) ? id : null;
}

function vimeo(source: string): string | null {
  const url = parseHttps(source, ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
  if (url === null) return null;
  const seg = segments(url);
  const player = url.hostname.toLowerCase() === 'player.vimeo.com';
  const id = player
    ? seg.length === 2 && seg[0] === 'video'
      ? seg[1]
      : undefined
    : seg.length === 1
      ? seg[0]
      : undefined;
  return id !== undefined && DIGITS.test(id) ? id : null;
}

function codepen(source: string): string | null {
  const url = parseHttps(source, ['codepen.io', 'www.codepen.io']);
  if (url === null) return null;
  const [user, pen, slug, ...rest] = segments(url);
  if (pen !== 'pen' || user === undefined || slug === undefined || rest.length > 0) return null;
  return CP_USER.test(user) && CP_SLUG.test(slug) ? `${user}/${slug}` : null;
}

function codesandbox(source: string): string | null {
  const url = parseHttps(source, ['codesandbox.io', 'www.codesandbox.io']);
  if (url === null) return null;
  const [kind, id, ...rest] = segments(url);
  if ((kind !== 's' && kind !== 'embed') || id === undefined || rest.length > 0) return null;
  return CS_ID.test(id) ? id : null;
}

const EXTRACTORS: Record<EmbedService, (source: string) => string | null> = {
  youtube,
  vimeo,
  codepen,
  codesandbox,
};

/** The URL the preview iframe loads, rebuilt from a validated id (backend `embedView().embed`). */
function embedUrl(service: EmbedService, id: string): string {
  switch (service) {
    case 'youtube':
      return `https://www.youtube.com/embed/${id}`;
    case 'vimeo':
      return `https://player.vimeo.com/video/${id}?title=0&byline=0`;
    case 'codepen': {
      const [user = '', slug = ''] = id.split('/');
      return `https://codepen.io/${user}/embed/${slug}?height=300&theme-id=0&default-tab=css,result&embed-version=2`;
    }
    case 'codesandbox':
      return `https://codesandbox.io/embed/${id}`;
  }
}

/** The id `service` finds in `source` (backend `extractEmbedId`), or null. */
export function extractEmbedId(service: EmbedService, source: string): string | null {
  return EXTRACTORS[service](source);
}

export type DetectedEmbed = { service: EmbedService; id: string; embed: string };

/**
 * The service of a pasted link (trying `preferred` first, e.g. the stored service), or null when
 * none of the four accepts it.
 */
export function detectEmbed(source: string, preferred?: EmbedService): DetectedEmbed | null {
  const order = preferred
    ? [preferred, ...EMBED_SERVICES.filter((s) => s !== preferred)]
    : EMBED_SERVICES;
  for (const service of order) {
    const id = EXTRACTORS[service](source);
    if (id !== null) return { service, id, embed: embedUrl(service, id) };
  }
  return null;
}
