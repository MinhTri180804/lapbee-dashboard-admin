import { useState } from 'react';
import { useForm, useWatch, type Path } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { isProblem, type FieldError } from '@/shared/api/errors';
import { useCan } from '@/shared/auth/permissions';
import { applyProblemToForm } from '@/shared/form/apply-problem-to-form';
import { messageFor } from '@/shared/form/error-messages';
import { useRebasingForm } from '@/shared/form/use-rebasing-form';
import { ConfirmDialog, Spinner, tabPanelProps, useToast } from '@/shared/ui';
import { isSiteTab } from '../components/labels';
import { PublishErrorsDialog } from '../components/PublishErrorsDialog';
import { SettingsGeneral } from '../components/SettingsGeneral';
import { SettingsHome } from '../components/SettingsHome';
import { SettingsJourney } from '../components/SettingsJourney';
import { SettingsTeam } from '../components/SettingsTeam';
import { SiteHeader } from '../components/SiteHeader';
import { usePublishSite } from '../hooks/use-publish-site';
import { useRevertSite } from '../hooks/use-revert-site';
import { useSaveSettings } from '../hooks/use-save-settings';
import { useSite } from '../hooks/use-site';
import { useUnsavedGuard } from '@/shared/form/use-unsaved-guard';
import type { MediaThumb } from '@/features/media';
import {
  BLOCK_OF,
  blockFor,
  SETTINGS_TAB,
  settingsLocation,
  settingsFormPath,
  settingsPatch,
  settingsToForm,
} from '../model/adapters';
import type {
  HomeBlock,
  JourneyBlock,
  MediaUrls,
  SettingsForm,
  SiteBlock,
  SiteDto,
  SiteTab,
  SiteView,
  TeamBlock,
} from '../model/types';
import styles from './SitePage.module.css';

/** Form paths for the error paths of a `PATCH /site/settings` problem; others stay unmatched. */
function settingsPathMap(error: { fieldErrors: { path: string }[] }) {
  const map: Partial<Record<string, Path<SettingsForm>>> = {};
  for (const { path } of error.fieldErrors) {
    const field = settingsFormPath(path);
    // settingsFormPath only returns paths of the form's own fields.
    if (field) map[path] = field as Path<SettingsForm>;
  }
  return map;
}

export function SitePage() {
  // Only a failed first load shows the error: a failed refetch keeps the cached data (and any
  // unsaved edits); the global query error toast reports it.
  const { data: site, isError } = useSite();
  if (site === undefined) {
    return isError ? (
      <p role="alert">Không tải được thông tin website. Thử lại sau.</p>
    ) : (
      <Spinner fullPage />
    );
  }
  return <SiteEditor site={site} />;
}

function SiteEditor({ site }: { site: SiteView }) {
  const toast = useToast();
  const canUpdate = useCan('site.update');
  const canPublish = useCan('site.publish');

  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  // `?tab=services` was a tab of its own before the services moved under the home tab.
  const oldServicesLink = rawTab === 'services';
  const tab: SiteTab = oldServicesLink ? 'home' : isSiteTab(rawTab) ? rawTab : 'general';
  // The open sub-tab of the tab, or undefined for the general tab.
  const block = blockFor(tab, oldServicesLink ? 'services' : searchParams.get('block'));
  const setTab = (next: SiteTab, nextBlock?: SiteBlock) => {
    setSearchParams(nextBlock ? { tab: next, block: nextBlock } : { tab: next }, {
      replace: true,
    });
  };

  const form = useForm<SettingsForm>({ defaultValues: settingsToForm(site.draft.settings) });
  const { isDirty } = form.formState;
  const heroMediaId = useWatch({ control: form.control, name: 'heroMediaId' });

  // URLs of hero images picked in this visit; the saved one comes with the site.
  const [picked, setPicked] = useState<MediaUrls>(new Map());
  const onHeroMedia = (m: MediaThumb) => {
    setPicked((prev) => new Map(prev).set(m.id, { url: m.url, thumbUrl: m.thumbUrl }));
  };
  const savedHero = site.draft.settings.heroImage;
  const heroImage = heroMediaId
    ? (picked.get(heroMediaId) ?? (savedHero?.id === heroMediaId ? savedHero : null))
    : null;

  const rebasing = useRebasingForm({
    form,
    server: { values: settingsToForm(site.draft.settings), version: site.settingsVersion },
    // A new server version replaces a clean form (P2-3). A dirty form keeps its baseline, so a
    // stale save still gets its 409, except right after a conflict: then the reload is rebased.
    followServerWhenClean: true,
    // Sent whole, so a rebase takes it whole too rather than mixing two versions' days.
    leaves: ['openingHours'],
  });
  const { baseline } = rebasing;

  const rebaseFromDto = (dto: SiteDto, sent: SettingsForm) => {
    rebasing.rebaseFromSent(
      { values: settingsToForm(dto.draft.settings), version: dto.version },
      sent,
    );
  };

  const currentPatch = () => settingsPatch(form.getValues(), baseline.initial, baseline.version);

  /** Shared handling for settings writes; conflicts are handled by the global dialog. */
  const handleWriteError = (error: unknown) => {
    if (isProblem(error, 'VERSION_CONFLICT')) {
      // Rebases now when a refetch already put a newer version in the cache, else on reload.
      rebasing.onConflict();
      return;
    }
    if (isProblem(error, 'VALIDATION_FAILED')) {
      applyProblemToForm(error, form.setError, settingsPathMap(error), []);
      const first = error.fieldErrors[0]?.path;
      const loc = first ? settingsLocation(first) : null;
      if (loc) setTab(loc.tab, loc.block);
      return;
    }
    toast.show({ kind: 'error', title: messageFor(error) });
  };

  const save = useSaveSettings();
  const onSaveDraft = () => {
    const patch = currentPatch();
    if (!patch) return;
    const sent = structuredClone(form.getValues());
    form.clearErrors();
    save.mutate(patch, {
      onSuccess: (dto) => {
        rebaseFromDto(dto, sent);
        toast.show({ kind: 'success', title: 'Đã lưu nháp' });
      },
      onError: handleWriteError,
    });
  };

  const publish = usePublishSite();
  const [publishErrors, setPublishErrors] = useState<FieldError[] | null>(null);
  const onPublish = () => {
    const patch = isDirty ? currentPatch() : null;
    const sent = structuredClone(form.getValues());
    /** The PATCH response; still null after a failure means the PATCH (if any) failed. */
    let patched: SiteDto | null = null;
    form.clearErrors();
    publish.mutate(
      {
        settingsPatch: patch,
        draftHash: site.draftHash,
        onPatched: (dto) => {
          patched = dto;
        },
      },
      {
        onSuccess: ({ site: dto }) => {
          rebaseFromDto(dto, sent);
          toast.show({
            kind: 'success',
            title: 'Đã xuất bản thay đổi',
            body: 'Website đã cập nhật nội dung mới.',
          });
        },
        onError: (error) => {
          if (patch && !patched) {
            handleWriteError(error);
            return;
          }
          // The publish step failed: the edits sent are saved, and a conflict here is about the
          // draftHash (an item changed), not the settings version, so no rebase is armed.
          if (patched) rebaseFromDto(patched, sent);
          if (isProblem(error, 'NOTHING_TO_PUBLISH')) {
            toast.show({ kind: 'info', title: 'Không có thay đổi để xuất bản' });
          } else if (isProblem(error, 'SITE_INVALID')) {
            setPublishErrors(error.fieldErrors);
          } else if (!isProblem(error, 'VERSION_CONFLICT')) {
            handleWriteError(error);
          }
        },
      },
    );
  };

  const revert = useRevertSite();
  const [confirmRevert, setConfirmRevert] = useState(false);
  const onRevert = () => {
    revert.mutate(site.draftHash, {
      onSuccess: (dto) => {
        setConfirmRevert(false);
        rebasing.resetTo({ values: settingsToForm(dto.draft.settings), version: dto.version });
        toast.show({ kind: 'success', title: 'Đã hoàn tác về bản đã xuất bản' });
      },
      onError: () => {
        setConfirmRevert(false);
      },
    });
  };

  // Read during render so the marks follow the errors as they are set and cleared. Sub-tab names
  // repeat across tabs (`seo`), so only the open tab's fields count.
  const errorKeys = Object.keys(form.formState.errors) as (keyof SettingsForm | 'root')[];
  const blocksWithErrors = new Set(
    errorKeys.flatMap((k) => {
      const b = k === 'root' || SETTINGS_TAB[k] !== tab ? undefined : BLOCK_OF[k];
      return b ? [b] : [];
    }),
  );
  const blockTabs = <B extends SiteBlock>() => ({
    block: block as B,
    onBlockChange: (next: B) => {
      setTab(tab, next);
    },
    blocksWithErrors,
  });

  const guard = useUnsavedGuard(isDirty);
  const readOnly = !canUpdate;
  const panel = { form, readOnly, warnings: site.warnings };
  const { hoursDisplay } = site.draft.settings;
  const serverError = form.formState.errors.root?.server?.message;

  return (
    <div className={styles.page}>
      <SiteHeader
        tab={tab}
        onTabChange={(next) => {
          setTab(next);
        }}
        unsaved={isDirty || site.dirty}
        savedLabel={site.savedLabel}
        canUpdate={canUpdate}
        canPublish={canPublish}
        saveDraftDisabled={!isDirty}
        saving={save.isPending}
        onSaveDraft={onSaveDraft}
        revertDisabled={!site.canRevert || !site.dirty}
        onRevert={() => {
          setConfirmRevert(true);
        }}
        publishing={publish.isPending}
        onPublish={onPublish}
      />
      <div className={styles.body}>
        <div className={styles.main} {...tabPanelProps('site', tab)}>
          {serverError ? (
            <p role="alert" className={styles.serverError}>
              {serverError}
            </p>
          ) : null}
          {tab === 'general' ? <SettingsGeneral {...panel} hoursDisplay={hoursDisplay} /> : null}
          {tab === 'home' ? (
            <SettingsHome
              {...panel}
              {...blockTabs<HomeBlock>()}
              heroImage={heroImage}
              onHeroMedia={onHeroMedia}
              hoursDisplay={hoursDisplay}
            />
          ) : null}
          {tab === 'team' ? <SettingsTeam {...panel} {...blockTabs<TeamBlock>()} /> : null}
          {tab === 'journey' ? <SettingsJourney {...panel} {...blockTabs<JourneyBlock>()} /> : null}
        </div>
        {/* The home hero preview (HeroPreview) is hidden for now, at the owner's request. */}
      </div>
      <ConfirmDialog
        open={confirmRevert}
        title="Đưa bản nháp về bản đã xuất bản gần nhất?"
        body="Mọi thay đổi chưa xuất bản sẽ mất."
        confirmLabel="Hoàn tác"
        tone="danger"
        busy={revert.isPending}
        onConfirm={onRevert}
        onCancel={() => {
          setConfirmRevert(false);
        }}
      />
      <PublishErrorsDialog
        open={publishErrors !== null}
        errors={publishErrors ?? []}
        draft={site.draft}
        onClose={() => {
          setPublishErrors(null);
        }}
      />
      {guard}
    </div>
  );
}
