import type { Body, Res } from '@/shared/api/types';
import type { OpeningHoursForm } from './opening-hours';

export type SiteDto = Res<'/admin/v1/site', 'get', 200>;
export type SiteDraft = SiteDto['draft'];
export type Settings = SiteDraft['settings'];
export type ServiceDto = SiteDraft['services'][number];
export type TeamDto = SiteDraft['team'][number];
export type TimelineDto = SiteDraft['timeline'][number];

export type ItemKind = 'services' | 'team' | 'timeline';
/** Every tab holds settings fields, so every tab offers "Lưu nháp". */
export type SiteTab = 'general' | 'home' | 'team' | 'journey';

export type ProcessStep = Settings['processSteps'][number];
export type Principle = Settings['principles'][number];
export type SectionIcon = ProcessStep['icon'];

/**
 * The settings form. `heroImage` and `hoursDisplay` are response-only; `bizPoints` are wrapped
 * in objects so `useFieldArray` can key them; `openingHours` is always an object (see
 * `OpeningHoursForm`).
 */
export type SettingsForm = Omit<
  Settings,
  'heroImage' | 'hoursDisplay' | 'bizPoints' | 'openingHours'
> & {
  bizPoints: { text: string }[];
  openingHours: OpeningHoursForm;
};

/** `position` is only set when editing an existing item. */
export type ServiceForm = Pick<ServiceDto, 'icon' | 'title' | 'desc' | 'time' | 'visible'> & {
  position?: number;
};
export type TeamForm = Pick<
  TeamDto,
  'name' | 'role' | 'since' | 'bio' | 'visible' | 'photoMediaId'
> & { position?: number };
export type TimelineForm = Pick<TimelineDto, 'year' | 'title' | 'body' | 'media' | 'quote'> & {
  photos: { mediaId: string | null; label: string }[];
};

export type ItemFormMap = {
  services: ServiceForm;
  team: TeamForm;
  timeline: TimelineForm;
};

export type ItemCreateBodyMap = {
  services: Body<'/admin/v1/site/services', 'post'>;
  team: Body<'/admin/v1/site/team', 'post'>;
  timeline: Body<'/admin/v1/site/timeline', 'post'>;
};

export type ItemPatchBodyMap = {
  services: Body<'/admin/v1/site/services/{id}', 'patch'>;
  team: Body<'/admin/v1/site/team/{id}', 'patch'>;
  timeline: Body<'/admin/v1/site/timeline/{id}', 'patch'>;
};

export type SettingsPatch = Body<'/admin/v1/site/settings', 'patch'>;

export type SiteView = {
  draft: SiteDto['draft'];
  published: SiteDto['published'];
  dirty: boolean;
  draftHash: string;
  settingsVersion: number;
  publicationNumber: number | null;
  savedLabel: string | null;
  canRevert: boolean;
  /** Warning path to message. */
  warnings: Map<string, string>;
};

/** Sub-tabs of the home tab, one per block of the landing home page. */
export type HomeBlock = 'hero' | 'stats' | 'services' | 'process' | 'biz' | 'posts';
/** Sub-tabs of the team tab. */
export type TeamBlock = 'intro' | 'members' | 'principles' | 'seo';
/** Sub-tabs of the journey tab. */
export type JourneyBlock = 'intro' | 'milestones' | 'cta' | 'seo';
export type SiteBlock = HomeBlock | TeamBlock | JourneyBlock;

/** A tab of the site page and, for a tab split into sub-tabs, one of them. */
export type SitePlace = { tab: SiteTab; block?: SiteBlock | undefined };

export type ErrorLocation = {
  tab: SiteTab;
  /** The sub-tab, for a setting of a tab split into sub-tabs. */
  block?: SiteBlock | undefined;
  itemId?: string;
  kind?: ItemKind;
  field: string;
};

/** URLs of the media chosen on an item page, by media id (for previews and thumbnails). */
export type MediaUrls = ReadonlyMap<string, { url: string; thumbUrl: string }>;
