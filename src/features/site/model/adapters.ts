import { formatDateTime } from '@/shared/lib/format-date';
import { openingHoursFormPath, openingHoursFromForm, openingHoursToForm } from './opening-hours';
import type {
  ErrorLocation,
  ItemCreateBodyMap,
  ItemFormMap,
  ItemKind,
  ItemPatchBodyMap,
  ServiceDto,
  ServiceForm,
  Settings,
  SettingsForm,
  SettingsPatch,
  HomeBlock,
  JourneyBlock,
  SiteBlock,
  SitePlace,
  TeamBlock,
  SiteDraft,
  SiteDto,
  SiteTab,
  SiteView,
  TeamDto,
  TeamForm,
  TimelineDto,
  TimelineForm,
} from './types';

export function toSiteView(dto: SiteDto): SiteView {
  return {
    draft: dto.draft,
    published: dto.published,
    dirty: dto.dirty,
    draftHash: dto.draftHash,
    settingsVersion: dto.version,
    publicationNumber: dto.publicationNumber,
    savedLabel:
      !dto.dirty && dto.publishedAt ? `Đã lưu · ${formatDateTime(dto.publishedAt)}` : null,
    canRevert: dto.published !== null,
    warnings: new Map(dto.warnings.map((w) => [w.path, w.message])),
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      k in b && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/** Fields of `form` that differ from `initial`. */
function changedFields<T extends object>(form: T, initial: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(form) as (keyof T)[]) {
    if (!deepEqual(form[key], initial[key])) out[key] = form[key];
  }
  return out;
}

const STATS_CELLS = 4;

export function settingsToForm(settings: Settings): SettingsForm {
  const { bizPoints, openingHours, ...withImage } = settings;
  // `heroImage` and `hoursDisplay` are response-only: they never go back in a PATCH.
  const rest: Partial<typeof withImage> = { ...withImage };
  delete rest.heroImage;
  delete rest.hoursDisplay;
  const stats = settings.stats.slice(0, STATS_CELLS).map((s) => ({ v: s.v, l: s.l }));
  while (stats.length < STATS_CELLS) stats.push({ v: '', l: '' });
  return {
    ...(rest as Omit<typeof withImage, 'heroImage' | 'hoursDisplay'>),
    stats,
    openingHours: openingHoursToForm(openingHours),
    bizPoints: bizPoints.map((text) => ({ text })),
    processSteps: settings.processSteps.map((s) => ({ ...s })),
    principles: settings.principles.map((p) => ({ ...p })),
  };
}

export function settingsPatch(
  form: SettingsForm,
  initial: SettingsForm,
  version: number,
): SettingsPatch | null {
  const { bizPoints, openingHours: hoursForm, ...changed } = changedFields(form, initial);
  // The form keeps fields the API does not see (custom hours left off, defaults while not
  // configured): compare what would be sent. The API replaces `openingHours` whole.
  const openingHours = hoursForm ? openingHoursFromForm(hoursForm) : undefined;
  const hoursChanged =
    openingHours !== undefined &&
    !deepEqual(openingHours, openingHoursFromForm(initial.openingHours));
  if (Object.keys(changed).length === 0 && bizPoints === undefined && !hoursChanged) return null;
  return {
    version,
    ...changed,
    ...(bizPoints ? { bizPoints: bizPoints.map((p) => p.text) } : {}),
    ...(hoursChanged ? { openingHours } : {}),
  };
}

export const SETTINGS_TAB: Record<keyof SettingsForm, SiteTab> = {
  name: 'general',
  phone: 'general',
  email: 'general',
  hours: 'general',
  openingHours: 'general',
  address: 'general',
  seoTitle: 'general',
  seoDesc: 'general',
  showEyebrow: 'home',
  eyebrow: 'home',
  eyebrowShowHours: 'home',
  h1a: 'home',
  h1b: 'home',
  h1hl: 'home',
  lead: 'home',
  cta1: 'home',
  cta2: 'home',
  stats: 'home',
  heroMediaId: 'home',
  heroImageLabel: 'home',
  servicesTitle: 'home',
  servicesIntro: 'home',
  servicesCta: 'home',
  processEyebrow: 'home',
  processTitle: 'home',
  processLead: 'home',
  processCta: 'home',
  processSteps: 'home',
  bizEyebrow: 'home',
  bizTitle: 'home',
  bizLead: 'home',
  bizCta: 'home',
  showBizPhone: 'home',
  bizPoints: 'home',
  postsTitle: 'home',
  postsCta: 'home',
  postsCount: 'home',
  teamSeoTitle: 'team',
  teamSeoDesc: 'team',
  teamEyebrow: 'team',
  teamTitle: 'team',
  teamLead: 'team',
  principlesLabel: 'team',
  principlesTitle: 'team',
  principlesIntro: 'team',
  principles: 'team',
  journeySeoTitle: 'journey',
  journeySeoDesc: 'journey',
  journeyEyebrow: 'journey',
  journeyTitle: 'journey',
  journeyLead: 'journey',
  journeyCtaTitle: 'journey',
  journeyCta: 'journey',
};

/** Sub-tabs of each tab in landing order, SEO last; the general tab has none. */
export const SITE_BLOCKS: Record<SiteTab, readonly SiteBlock[]> = {
  general: [],
  home: ['hero', 'stats', 'services', 'process', 'biz', 'posts'] satisfies HomeBlock[],
  team: ['intro', 'members', 'principles', 'seo'] satisfies TeamBlock[],
  journey: ['intro', 'milestones', 'cta', 'seo'] satisfies JourneyBlock[],
};

/** The sub-tab of `tab` named `value`, else its first one (undefined for a tab without any). */
export function blockFor(tab: SiteTab, value: string | null): SiteBlock | undefined {
  const blocks = SITE_BLOCKS[tab];
  return blocks.find((b) => b === value) ?? blocks[0];
}

/** The sub-tab of each setting outside the general tab. */
export const BLOCK_OF: Partial<Record<keyof SettingsForm, SiteBlock>> = {
  showEyebrow: 'hero',
  eyebrow: 'hero',
  eyebrowShowHours: 'hero',
  h1a: 'hero',
  h1b: 'hero',
  h1hl: 'hero',
  lead: 'hero',
  cta1: 'hero',
  cta2: 'hero',
  heroMediaId: 'hero',
  heroImageLabel: 'hero',
  stats: 'stats',
  servicesTitle: 'services',
  servicesIntro: 'services',
  servicesCta: 'services',
  processEyebrow: 'process',
  processTitle: 'process',
  processLead: 'process',
  processCta: 'process',
  processSteps: 'process',
  bizEyebrow: 'biz',
  bizTitle: 'biz',
  bizLead: 'biz',
  bizCta: 'biz',
  showBizPhone: 'biz',
  bizPoints: 'biz',
  postsTitle: 'posts',
  postsCta: 'posts',
  postsCount: 'posts',
  teamEyebrow: 'intro',
  teamTitle: 'intro',
  teamLead: 'intro',
  principlesLabel: 'principles',
  principlesTitle: 'principles',
  principlesIntro: 'principles',
  principles: 'principles',
  teamSeoTitle: 'seo',
  teamSeoDesc: 'seo',
  journeyEyebrow: 'intro',
  journeyTitle: 'intro',
  journeyLead: 'intro',
  journeyCtaTitle: 'cta',
  journeyCta: 'cta',
  journeySeoTitle: 'seo',
  journeySeoDesc: 'seo',
};

/** Where a settings field (or a path under it, `processSteps.2.title`) is edited. */
export function settingsLocation(path: string): SitePlace | null {
  const [key] = path.split('.');
  if (key === undefined || !isSettingsKey(key)) return null;
  const block = BLOCK_OF[key];
  return block ? { tab: SETTINGS_TAB[key], block } : { tab: SETTINGS_TAB[key] };
}

/** Leaf fields of the list entries, by list. */
const LIST_FIELDS: Partial<Record<keyof SettingsForm, readonly string[]>> = {
  stats: ['v', 'l'],
  processSteps: ['icon', 'title', 'desc', 'badge'],
  principles: ['icon', 'title', 'desc', 'proof'],
};

/**
 * The form path for a `PATCH /site/settings` error path, or null when the form has no such
 * field: `bizPoints.1` → `bizPoints.1.text`, `processSteps.2.title` as is, and the
 * `openingHours.…` paths through `openingHoursFormPath`.
 */
export function settingsFormPath(path: string): string | null {
  const [key, index, field, ...extra] = path.split('.');
  if (key === 'openingHours') return openingHoursFormPath(path.split('.').slice(1));
  if (key === undefined || !isSettingsKey(key) || extra.length > 0) return null;
  if (index === undefined) return key;
  if (!/^\d+$/.test(index)) return null;
  if (key === 'bizPoints') return field === undefined ? `${path}.text` : null;
  const fields = LIST_FIELDS[key];
  if (!fields) return null;
  // A list entry itself (`processSteps.2`) has no control: report it on its title.
  if (field === undefined) return fields.includes('title') ? `${path}.title` : null;
  return fields.includes(field) ? path : null;
}

export function serviceToForm(s: ServiceDto): ServiceForm {
  return {
    icon: s.icon,
    title: s.title,
    desc: s.desc,
    time: s.time,
    visible: s.visible,
    position: s.position,
  };
}

export function teamToForm(m: TeamDto): TeamForm {
  return {
    name: m.name,
    role: m.role,
    since: m.since,
    bio: m.bio,
    visible: m.visible,
    photoMediaId: m.photoMediaId,
    position: m.position,
  };
}

export function timelineToForm(t: TimelineDto): TimelineForm {
  return {
    year: t.year,
    title: t.title,
    body: t.body,
    media: t.media,
    quote: { text: t.quote.text, by: t.quote.by, role: t.quote.role },
    photos: t.photos.map((p) => ({ mediaId: p.mediaId, label: p.label })),
  };
}

export function newItemForm<K extends ItemKind>(kind: K, currentYear: number): ItemFormMap[K];
export function newItemForm(kind: ItemKind, currentYear: number): ItemFormMap[ItemKind] {
  switch (kind) {
    case 'services':
      return { icon: 'laptop', title: '', desc: '', time: '', visible: true };
    case 'team':
      return {
        name: '',
        role: '',
        since: currentYear,
        bio: '',
        visible: true,
        photoMediaId: null,
      };
    case 'timeline':
      return {
        year: String(currentYear),
        title: '',
        body: '',
        media: 'none',
        photos: [],
        quote: { text: '', by: '', role: '' },
      };
  }
}

/** `position` argument wins over `form.position`; omitted from the body when neither is set. */
export function itemCreateBody<K extends ItemKind>(
  kind: K,
  form: ItemFormMap[K],
  position?: number,
): ItemCreateBodyMap[K];
export function itemCreateBody(
  kind: ItemKind,
  form: ItemFormMap[ItemKind],
  position?: number,
): ItemCreateBodyMap[ItemKind] {
  if (kind === 'timeline') {
    const { year, title, body, media, quote, photos } = form as TimelineForm;
    return { year, title, body, media, quote, photos };
  }
  const { position: formPosition, ...rest } = form as ServiceForm | TeamForm;
  const pos = position ?? formPosition;
  return pos === undefined ? rest : { ...rest, position: pos };
}

export function itemPatchBody<K extends ItemKind>(
  kind: K,
  form: ItemFormMap[K],
  initial: ItemFormMap[K],
  version: number,
): ItemPatchBodyMap[K];
export function itemPatchBody(
  _kind: ItemKind,
  form: ItemFormMap[ItemKind],
  initial: ItemFormMap[ItemKind],
  version: number,
): ItemPatchBodyMap[ItemKind] {
  return { version, ...changedFields(form, initial) };
}

/** The sub-tab holding each item list. */
const ITEM_PLACE: Record<ItemKind, SitePlace> = {
  services: { tab: 'home', block: 'services' },
  team: { tab: 'team', block: 'members' },
  timeline: { tab: 'journey', block: 'milestones' },
};

/** `/site?tab=home&block=services`, or `/site?tab=general`. */
export function siteHref(place: SitePlace): string {
  return place.block ? `/site?tab=${place.tab}&block=${place.block}` : `/site?tab=${place.tab}`;
}

/** The site page tab (and sub-tab) holding an item list. */
export function itemPlace(kind: ItemKind): SitePlace {
  return ITEM_PLACE[kind];
}

export function isItemKind(s: string): s is ItemKind {
  return s === 'services' || s === 'team' || s === 'timeline';
}

function isSettingsKey(s: string): s is keyof SettingsForm {
  return Object.hasOwn(SETTINGS_TAB, s);
}

/** Maps a server error/warning path such as `services.2.title` to where it lives in the UI. */
export function locateError(path: string, draft: SiteDraft): ErrorLocation | null {
  const [head, ...rest] = path.split('.');
  if (head === undefined || rest.length === 0) return null;
  if (head === 'settings') {
    const field = rest.join('.');
    const loc = settingsLocation(field);
    return loc ? { ...loc, field } : null;
  }
  if (!isItemKind(head)) return null;
  const [index, ...fieldParts] = rest;
  if (index === undefined || !/^\d+$/.test(index) || fieldParts.length === 0) return null;
  const item = draft[head][Number(index)];
  if (!item) return null;
  return { ...ITEM_PLACE[head], kind: head, itemId: item.id, field: fieldParts.join('.') };
}
