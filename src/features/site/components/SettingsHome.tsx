import { ImageUp, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { MediaPicker, PORTRAIT_ASPECT, type MediaThumb } from '@/features/media';
import { Button, Select, Switch, tabPanelProps, Tabs, TextArea, TextField } from '@/shared/ui';
import { NO_UPDATE_TITLE, SETTINGS_LABEL } from './labels';
import { Field, fieldError } from './Section';
import { SettingsText } from './SettingsFields';
import type { HomeBlock } from '../model/types';
import type { SettingsPanelProps } from './SettingsGeneral';
import { EntryList, PointList } from './SettingsLists';
import { ServicesList } from './ServicesList';
import { SettingsServices } from './SettingsServices';
import styles from './Settings.module.css';

const HEADLINE = ['h1a', 'h1b', 'h1hl'] as const;
const STAT_ROWS = [
  { v: 'stats.0.v', l: 'stats.0.l' },
  { v: 'stats.1.v', l: 'stats.1.l' },
  { v: 'stats.2.v', l: 'stats.2.l' },
  { v: 'stats.3.v', l: 'stats.3.l' },
] as const;

/** Home sub-tabs, in landing order. */
const BLOCK_TABS: { value: HomeBlock; label: string }[] = [
  { value: 'hero', label: 'Phần mở đầu' },
  { value: 'stats', label: 'Dải số liệu' },
  { value: 'services', label: 'Dịch vụ' },
  { value: 'process', label: 'Quy trình' },
  { value: 'biz', label: 'Doanh nghiệp' },
  { value: 'posts', label: 'Bài đăng mới' },
];

/** One home block: a short note on where it shows, then its fields. */
function Block({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <div className={styles.block}>
      <p className="lb-label">{hint}</p>
      {children}
    </div>
  );
}

const POSTS_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6].map((n) => ({
  value: String(n),
  label: `${String(n)} bài`,
}));

export type SettingsHomeProps = SettingsPanelProps & {
  /** The hero image shown for the current `heroMediaId`, or null. */
  heroImage: { thumbUrl: string } | null;
  /** Remembers the URLs of a picked hero image. */
  onHeroMedia: (m: MediaThumb) => void;
  block: HomeBlock;
  onBlockChange: (block: HomeBlock) => void;
  /** Sub-tabs holding a field with an error. */
  blocksWithErrors: ReadonlySet<HomeBlock>;
};

export function SettingsHome(props: SettingsHomeProps) {
  const { form, readOnly, warnings, block } = props;
  const { register, control, formState } = form;
  const { errors } = formState;
  const [showEyebrow, showHeroBadge] = useWatch({
    control,
    name: ['showEyebrow', 'showHeroBadge'],
  });
  const warn = (path: string) => warnings.get(`settings.${path}`);
  const text = { form, readOnly, warnings };

  return (
    <>
      <Tabs
        label="Các khối trang chủ"
        idPrefix="site-home"
        variant="pill"
        items={BLOCK_TABS.map((t) => ({ ...t, marked: props.blocksWithErrors.has(t.value) }))}
        value={block}
        onChange={(v) => {
          props.onBlockChange(v as HomeBlock);
        }}
      />
      <div {...tabPanelProps('site-home', block)} className={styles.blockPanel}>
        {block === 'hero' ? (
          <Block hint="Hero · đầu trang chủ">
            <div className={styles.sunken}>
              <Controller
                control={control}
                name="showEyebrow"
                render={({ field }) => (
                  <Switch
                    label={SETTINGS_LABEL.showEyebrow}
                    checked={field.value}
                    onChange={field.onChange}
                    disabled={readOnly}
                  />
                )}
              />
              <Field warning={warn('eyebrow')}>
                <TextField
                  label={SETTINGS_LABEL.eyebrow}
                  className={styles.hideLabel}
                  readOnly={readOnly}
                  disabled={!showEyebrow}
                  {...fieldError(errors.eyebrow?.message)}
                  {...register('eyebrow')}
                />
              </Field>
            </div>
            <div className={styles.gridNarrow}>
              {HEADLINE.map((name) => (
                <Field key={name} warning={warn(name)}>
                  <TextField
                    label={SETTINGS_LABEL[name]}
                    readOnly={readOnly}
                    {...fieldError(errors[name]?.message)}
                    {...register(name)}
                  />
                </Field>
              ))}
            </div>
            <Field warning={warn('lead')}>
              <TextArea
                label={SETTINGS_LABEL.lead}
                rows={3}
                readOnly={readOnly}
                {...fieldError(errors.lead?.message)}
                {...register('lead')}
              />
            </Field>
            <div className={styles.grid}>
              <Field warning={warn('cta1')}>
                <TextField
                  label={SETTINGS_LABEL.cta1}
                  hint="Dẫn tới trang Đặt lịch"
                  readOnly={readOnly}
                  {...fieldError(errors.cta1?.message)}
                  {...register('cta1')}
                />
              </Field>
              <Field warning={warn('cta2')}>
                <TextField
                  label={SETTINGS_LABEL.cta2}
                  hint="Cuộn tới mục Dịch vụ"
                  readOnly={readOnly}
                  {...fieldError(errors.cta2?.message)}
                  {...register('cta2')}
                />
              </Field>
            </div>
            <HeroImageField {...props} />
            <div className={styles.sunken}>
              <Controller
                control={control}
                name="showHeroBadge"
                render={({ field }) => (
                  <Switch
                    label={SETTINGS_LABEL.showHeroBadge}
                    checked={field.value}
                    onChange={field.onChange}
                    disabled={readOnly}
                  />
                )}
              />
              <div className={styles.badgeRow}>
                <TextField
                  label="Ô số liệu · giá trị"
                  placeholder="vd. 14+"
                  readOnly={readOnly}
                  disabled={!showHeroBadge}
                  {...fieldError(errors.heroBadge?.v?.message)}
                  {...register('heroBadge.v')}
                />
                <TextArea
                  label="Ô số liệu · nhãn"
                  hint="Xuống dòng được"
                  rows={2}
                  readOnly={readOnly}
                  disabled={!showHeroBadge}
                  {...fieldError(errors.heroBadge?.l?.message)}
                  {...register('heroBadge.l')}
                />
              </div>
            </div>
          </Block>
        ) : null}
        {block === 'stats' ? (
          <Block hint="4 ô · dưới phần mở đầu">
            <div className={styles.stats}>
              {STAT_ROWS.map((paths, i) => {
                const n = `0${String(i + 1)}`;
                const rowErrors = errors.stats?.[i];
                return (
                  <div key={i} className={styles.statRow}>
                    <span className={styles.statNo} aria-hidden="true">
                      {n}
                    </span>
                    <Field warning={warn(paths.v)}>
                      <TextField
                        label={`Số liệu ${n} · giá trị`}
                        className={styles.hideLabel}
                        readOnly={readOnly}
                        {...fieldError(rowErrors?.v?.message)}
                        {...register(paths.v)}
                      />
                    </Field>
                    <Field warning={warn(paths.l)}>
                      <TextField
                        label={`Số liệu ${n} · nhãn`}
                        className={styles.hideLabel}
                        readOnly={readOnly}
                        {...fieldError(rowErrors?.l?.message)}
                        {...register(paths.l)}
                      />
                    </Field>
                  </div>
                );
              })}
            </div>
          </Block>
        ) : null}
        {block === 'services' ? (
          <Block hint="Tiêu đề khối · thẻ dịch vụ cũng hiện ở trang Đặt lịch">
            <SettingsServices form={form} readOnly={readOnly} warnings={warnings} />
            <ServicesList />
          </Block>
        ) : null}
        {block === 'process' ? (
          <Block hint="Tối đa 6 bước · tự đánh số">
            <div className={styles.grid}>
              <SettingsText {...text} name="processEyebrow" placeholder="vd. Quy trình" />
              <SettingsText {...text} name="processCta" placeholder="vd. Bắt đầu bước 1" />
            </div>
            <SettingsText {...text} name="processTitle" rows={2} hint="Xuống dòng được" />
            <SettingsText {...text} name="processLead" rows={2} />
            <EntryList
              form={form}
              readOnly={readOnly}
              name="processSteps"
              noun="Bước"
              addLabel="Thêm bước"
              defaultIcon="phone-call"
              extra={{ key: 'badge', label: 'Nhãn góc', placeholder: 'vd. ~ 5 phút' }}
            />
          </Block>
        ) : null}
        {block === 'biz' ? (
          <Block hint="Khối dịch vụ cho văn phòng">
            <div className={styles.grid}>
              <SettingsText {...text} name="bizEyebrow" placeholder="vd. Doanh nghiệp" />
              <SettingsText {...text} name="bizCta" placeholder="vd. Liên hệ tư vấn" />
            </div>
            <SettingsText {...text} name="bizTitle" />
            <SettingsText {...text} name="bizLead" rows={2} />
            <Controller
              control={control}
              name="showBizPhone"
              render={({ field }) => (
                <Switch
                  label={`${SETTINGS_LABEL.showBizPhone} (số lấy từ Hotline ở Thông tin chung)`}
                  checked={field.value}
                  onChange={field.onChange}
                  disabled={readOnly}
                />
              )}
            />
            <span className="lb-label">Lợi ích · tối đa 8</span>
            <PointList form={form} readOnly={readOnly} />
          </Block>
        ) : null}
        {block === 'posts' ? (
          <Block hint="Lấy các bài mới nhất">
            <div className={styles.grid}>
              <SettingsText {...text} name="postsTitle" placeholder="vd. Bài đăng mới" />
              <SettingsText {...text} name="postsCta" placeholder="vd. Tất cả bài đăng" />
            </div>
            <Controller
              control={control}
              name="postsCount"
              render={({ field, fieldState }) => (
                <div className={styles.narrow}>
                  <Select
                    label={SETTINGS_LABEL.postsCount}
                    options={POSTS_COUNT_OPTIONS}
                    value={String(field.value)}
                    disabled={readOnly}
                    onChange={(v) => {
                      field.onChange(Number(v));
                    }}
                  />
                  {fieldState.error?.message ? (
                    <p role="alert" className={styles.error}>
                      {fieldState.error.message}
                    </p>
                  ) : null}
                </div>
              )}
            />
          </Block>
        ) : null}
      </div>
    </>
  );
}

function HeroImageField({ form, readOnly, warnings, heroImage, onHeroMedia }: SettingsHomeProps) {
  const { setValue, control, formState } = form;
  const heroMediaId = useWatch({ control, name: 'heroMediaId' });
  const [picking, setPicking] = useState(false);
  const noUpdate = readOnly ? NO_UPDATE_TITLE : undefined;
  const error = formState.errors.heroMediaId?.message;
  return (
    <div className={styles.heroImage}>
      {heroImage ? (
        <img
          className={styles.heroThumb}
          src={heroImage.thumbUrl}
          alt=""
          data-testid="hero-thumb"
        />
      ) : (
        <span className={styles.heroEmpty} aria-hidden="true">
          <span className="lb-label">{heroMediaId ? 'Ảnh đã bị xoá' : '4 : 5'}</span>
        </span>
      )}
      <div className={styles.heroSide}>
        <span className="lb-label">Bên phải · ảnh hero</span>
        <p className={styles.note}>
          Ảnh dọc tỉ lệ 4:5. Chưa có ảnh thì website hiện khung gạch chéo với nhãn bên dưới.
        </p>
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button
            variant="secondary"
            size="sm"
            icon={ImageUp}
            disabled={readOnly}
            title={noUpdate}
            onClick={() => {
              setPicking(true);
            }}
          >
            {heroMediaId ? 'Đổi ảnh' : 'Chọn ảnh'}
          </Button>
          {heroMediaId ? (
            <Button
              variant="ghost"
              size="sm"
              icon={X}
              disabled={readOnly}
              title={noUpdate}
              onClick={() => {
                setValue('heroMediaId', null, { shouldDirty: true });
              }}
            >
              Bỏ ảnh
            </Button>
          ) : null}
        </div>
        <SettingsText
          form={form}
          readOnly={readOnly}
          warnings={warnings}
          name="heroImageLabel"
          hint="Hiện trên khung khi chưa có ảnh, và là chữ thay thế của ảnh"
        />
      </div>
      <MediaPicker
        crop={PORTRAIT_ASPECT}
        open={picking}
        title="Chọn ảnh hero"
        onClose={() => {
          setPicking(false);
        }}
        onPick={(m) => {
          onHeroMedia(m);
          setValue('heroMediaId', m.id, { shouldDirty: true });
          form.clearErrors('heroMediaId');
          setPicking(false);
        }}
      />
    </div>
  );
}
