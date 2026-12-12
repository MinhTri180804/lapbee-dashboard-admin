import { ImageUp, X } from 'lucide-react';
import { useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { MediaPicker, PORTRAIT_ASPECT, type MediaThumb } from '@/features/media';
import { Button, Select, Switch, TextArea, TextField } from '@/shared/ui';
import { Block, BlockTabs, type BlockTabsProps } from './BlockTabs';
import { NO_UPDATE_TITLE, SETTINGS_LABEL, SETTINGS_PLACEHOLDER } from './labels';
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

const POSTS_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6].map((n) => ({
  value: String(n),
  label: `${String(n)} bài`,
}));

/** Where hero images uploaded from the settings go in the media library. */
const HERO_FOLDER = ['Trang chủ'];

export type SettingsHomeProps = SettingsPanelProps &
  BlockTabsProps<HomeBlock> & {
    /** The hero image shown for the current `heroMediaId`, or null. */
    heroImage: { thumbUrl: string } | null;
    /** Remembers the URLs of a picked hero image. */
    onHeroMedia: (m: MediaThumb) => void;
    /** `hoursDisplay` of the saved draft, shown after the eyebrow when `eyebrowShowHours`. */
    hoursDisplay: string;
  };

export function SettingsHome(props: SettingsHomeProps) {
  const { form, readOnly, warnings, block } = props;
  const { register, control, formState } = form;
  const { errors } = formState;
  const [showEyebrow, eyebrow, eyebrowShowHours] = useWatch({
    control,
    name: ['showEyebrow', 'eyebrow', 'eyebrowShowHours'],
  });
  const hoursUnsaved =
    formState.dirtyFields.openingHours !== undefined || formState.dirtyFields.hours === true;
  const warn = (path: string) => warnings.get(`settings.${path}`);
  const text = { form, readOnly, warnings };

  return (
    <BlockTabs
      label="Các khối trang chủ"
      idPrefix="site-home"
      items={BLOCK_TABS}
      block={block}
      onBlockChange={props.onBlockChange}
      blocksWithErrors={props.blocksWithErrors}
    >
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
                placeholder={SETTINGS_PLACEHOLDER.eyebrow}
                className={styles.hideLabel}
                readOnly={readOnly}
                disabled={!showEyebrow}
                {...fieldError(errors.eyebrow?.message)}
                {...register('eyebrow')}
              />
            </Field>
            <Controller
              control={control}
              name="eyebrowShowHours"
              render={({ field }) => (
                <Switch
                  label={SETTINGS_LABEL.eyebrowShowHours}
                  checked={field.value}
                  onChange={field.onChange}
                  disabled={readOnly || !showEyebrow}
                />
              )}
            />
            {showEyebrow && eyebrowShowHours ? (
              <div className={styles.eyebrowPreview}>
                <p>
                  <span className="lb-label">
                    Xem trước{hoursUnsaved ? ' · giờ theo bản đã lưu' : ''}
                  </span>{' '}
                  <span data-testid="eyebrow-preview">
                    {[eyebrow.trim(), props.hoursDisplay].filter(Boolean).join(' · ')}
                  </span>
                </p>
                <p className={styles.hint}>
                  {props.hoursDisplay
                    ? 'Bỏ phần giờ gõ tay trong dòng trạng thái để không bị lặp.'
                    : 'Chưa có giờ hoạt động để hiện. Cấu hình ở Thông tin chung.'}
                </p>
              </div>
            ) : null}
          </div>
          <div className={styles.gridNarrow}>
            {HEADLINE.map((name) => (
              <Field key={name} warning={warn(name)}>
                <TextField
                  label={SETTINGS_LABEL[name]}
                  placeholder={SETTINGS_PLACEHOLDER[name]}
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
              placeholder={SETTINGS_PLACEHOLDER.lead}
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
                placeholder={SETTINGS_PLACEHOLDER.cta1}
                hint="Dẫn tới trang Đặt lịch"
                readOnly={readOnly}
                {...fieldError(errors.cta1?.message)}
                {...register('cta1')}
              />
            </Field>
            <Field warning={warn('cta2')}>
              <TextField
                label={SETTINGS_LABEL.cta2}
                placeholder={SETTINGS_PLACEHOLDER.cta2}
                hint="Cuộn tới mục Dịch vụ"
                readOnly={readOnly}
                {...fieldError(errors.cta2?.message)}
                {...register('cta2')}
              />
            </Field>
          </div>
          <HeroImageField {...props} />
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
                      placeholder="vd. 14+"
                      className={styles.hideLabel}
                      readOnly={readOnly}
                      {...fieldError(rowErrors?.v?.message)}
                      {...register(paths.v)}
                    />
                  </Field>
                  <Field warning={warn(paths.l)}>
                    <TextField
                      label={`Số liệu ${n} · nhãn`}
                      placeholder="vd. Năm kinh nghiệm"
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
        <Block hint="Các bước tự đánh số theo thứ tự">
          <div className={styles.grid}>
            <SettingsText {...text} name="processEyebrow" />
            <SettingsText {...text} name="processCta" />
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
            <SettingsText {...text} name="bizEyebrow" />
            <SettingsText {...text} name="bizCta" />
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
            <SettingsText {...text} name="postsTitle" />
            <SettingsText {...text} name="postsCta" />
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
    </BlockTabs>
  );
}

function HeroImageField({ form, readOnly, warnings, heroImage, onHeroMedia }: SettingsHomeProps) {
  const { setValue, control, formState } = form;
  const heroMediaId = useWatch({ control, name: 'heroMediaId' });
  const [picking, setPicking] = useState(false);
  const noUpdate = readOnly ? NO_UPDATE_TITLE : undefined;
  const error = formState.errors.heroMediaId?.message;
  const pick = () => {
    setPicking(true);
  };
  return (
    <div className={styles.heroImage}>
      <span className="lb-label">Ảnh hero · bên phải trang chủ, ảnh dọc 4:5</span>
      <div className={styles.heroRow}>
        <div className={styles.heroFrameCol}>
          {/* The frame itself opens the picker: the image, or the empty hatched frame. */}
          <button
            type="button"
            className={styles.heroFrame}
            disabled={readOnly}
            title={noUpdate}
            aria-label={heroImage ? 'Đổi ảnh' : 'Chọn ảnh'}
            onClick={pick}
          >
            {heroImage ? (
              <>
                <img
                  className={styles.heroThumb}
                  src={heroImage.thumbUrl}
                  alt=""
                  data-testid="hero-thumb"
                />
                <span className={styles.heroOverlay} aria-hidden="true">
                  <ImageUp size={18} />
                  Đổi ảnh
                </span>
              </>
            ) : (
              <span className={styles.heroEmpty} aria-hidden="true">
                <ImageUp size={20} />
                <span>{heroMediaId ? 'Ảnh đã bị xoá' : 'Chọn ảnh'}</span>
                <span className="lb-label">4 : 5</span>
              </span>
            )}
          </button>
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
        <div className={styles.heroSide}>
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
          <SettingsText
            form={form}
            readOnly={readOnly}
            warnings={warnings}
            name="heroImageLabel"
            hint="Hiện trên khung gạch chéo khi chưa có ảnh, và là chữ thay thế của ảnh."
          />
        </div>
      </div>
      <MediaPicker
        crop={PORTRAIT_ASPECT}
        uploadTo={HERO_FOLDER}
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
