import { useEffect, useState } from 'react';
import { Controller, useWatch, type Control, type UseFormReturn } from 'react-hook-form';
import { Button, CharCount, ConfirmDialog, Select, Switch, TextField } from '@/shared/ui';
import { cx } from '@/shared/ui/cx';
import {
  DAY_LABEL,
  isTimeValue,
  openingHoursToForm,
  parseTime,
  rangeError,
  stepTime,
  TIME_FORMAT_ERROR,
  type TimeRange,
} from '../model/opening-hours';
import type { SettingsForm } from '../model/types';
import { SETTINGS_LABEL } from './labels';
import { Field, fieldError, Section } from './Section';
import styles from './OpeningHours.module.css';

/** `openingHours.days.3.isOpen`, typed as a form path. */
function dayPath<S extends string>(i: number, field: S): `openingHours.days.${number}.${S}` {
  return `openingHours.days.${String(i)}.${field}` as `openingHours.days.${number}.${S}`;
}

type TimeName =
  | 'openingHours.defaultHours.open'
  | 'openingHours.defaultHours.close'
  | `openingHours.days.${number}.hours.open`
  | `openingHours.days.${number}.hours.close`;

/**
 * A typed `HH:MM` time. Leaving the field tidies what was typed (`830` → `08:30`); ↑ and ↓
 * move it by 5 minutes. What cannot be read stays as typed, and the range reports it.
 */
function TimeInput({
  control,
  name,
  label,
  invalid,
  readOnly,
}: {
  control: Control<SettingsForm>;
  name: TimeName;
  label: string;
  invalid: boolean;
  readOnly: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <TextField
          label={label}
          className={cx(styles.time, styles.hideLabel)}
          ref={field.ref}
          name={field.name}
          value={field.value}
          placeholder="HH:MM"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          readOnly={readOnly}
          invalid={invalid}
          onChange={(e) => {
            field.onChange(e.target.value);
          }}
          onBlur={() => {
            const time = parseTime(field.value);
            if (time !== null && time !== field.value) field.onChange(time);
            field.onBlur();
          }}
          onKeyDown={(e) => {
            if (readOnly || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            const next = stepTime(field.value, e.key === 'ArrowUp' ? 1 : -1);
            if (next === null) return;
            e.preventDefault();
            field.onChange(next);
          }}
        />
      )}
    />
  );
}

/** An open and a close time, `open – close`, with one error line under them. */
function RangeFields({
  control,
  base,
  label,
  range,
  errors,
  readOnly,
}: {
  control: Control<SettingsForm>;
  base: 'openingHours.defaultHours' | `openingHours.days.${number}.hours`;
  label: string;
  range: TimeRange;
  errors: { open?: { message?: string }; close?: { message?: string } } | undefined;
  readOnly: boolean;
}) {
  const local = rangeError(range);
  const message = errors?.open?.message ?? errors?.close?.message ?? local;
  const badOpen = Boolean(errors?.open?.message) || !isTimeValue(range.open);
  const badClose =
    Boolean(errors?.close?.message) ||
    !isTimeValue(range.close) ||
    (local !== undefined && local !== TIME_FORMAT_ERROR);
  return (
    <div className={styles.rangeCol}>
      <div className={styles.range}>
        <TimeInput
          control={control}
          name={`${base}.open`}
          label={`${label}: mở cửa`}
          invalid={badOpen}
          readOnly={readOnly}
        />
        <span aria-hidden="true">–</span>
        <TimeInput
          control={control}
          name={`${base}.close`}
          label={`${label}: đóng cửa`}
          invalid={badClose}
          readOnly={readOnly}
        />
      </div>
      {message ? (
        <p role="alert" className={styles.error}>
          {message}
        </p>
      ) : null}
    </div>
  );
}

const MODE_OPTIONS = [
  { value: 'default', label: 'Theo giờ chung' },
  { value: 'custom', label: 'Giờ riêng' },
];

export type OpeningHoursFieldsProps = {
  form: UseFormReturn<SettingsForm>;
  readOnly: boolean;
  warnings: Map<string, string>;
  /** `hoursDisplay` of the saved draft: what the website shows. */
  hoursDisplay: string;
};

/** The "Giờ hoạt động" section of the general tab: common hours, 7 days, display override. */
export function OpeningHoursFields({
  form,
  readOnly,
  warnings,
  hoursDisplay,
}: OpeningHoursFieldsProps) {
  const { control, register, setValue, formState } = form;
  const { errors, dirtyFields } = formState;
  const hoursErrors = errors.openingHours;
  const value = useWatch({ control, name: 'openingHours' });
  const hours = useWatch({ control, name: 'hours' });
  const [confirmClear, setConfirmClear] = useState(false);

  // While not configured the fields show defaults; editing any of them configures the hours.
  useEffect(() => {
    const sub = form.watch((values, { name }) => {
      if (!name?.startsWith('openingHours.') || name === 'openingHours.configured') return;
      if (values.openingHours?.configured === false) {
        setValue('openingHours.configured', true, { shouldDirty: true });
      }
    });
    return () => {
      sub.unsubscribe();
    };
  }, [form, setValue]);

  const onClear = () => {
    setValue('openingHours', openingHoursToForm(null), { shouldDirty: true });
    setConfirmClear(false);
  };

  const unsaved = dirtyFields.openingHours !== undefined || dirtyFields.hours === true;
  const disabled = readOnly;

  return (
    <Section
      title={SETTINGS_LABEL.openingHours}
      meta="Header · Footer · Dòng trạng thái trang chủ"
      actions={
        value.configured && !readOnly ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmClear(true);
            }}
          >
            Xoá cấu hình giờ hoạt động
          </Button>
        ) : null
      }
    >
      {value.configured ? null : (
        <p className={styles.note}>
          Chưa cấu hình giờ hoạt động. Chỉnh một ô bất kỳ bên dưới để bắt đầu; cấu hình chỉ được lưu
          khi bấm Lưu nháp.
        </p>
      )}
      <div className={styles.common}>
        <div className={styles.commonRow}>
          <span className={styles.rowLabel}>Khung giờ chung</span>
          <RangeFields
            control={control}
            base="openingHours.defaultHours"
            label="Khung giờ chung"
            range={value.defaultHours}
            errors={hoursErrors?.defaultHours}
            readOnly={readOnly}
          />
        </div>
        <Field extra={<CharCount value={value.closedReason} max={200} />}>
          <TextField
            label="Lý do nghỉ chung"
            hint="Dùng cho ngày nghỉ không ghi lý do riêng"
            readOnly={readOnly}
            {...fieldError(hoursErrors?.closedReason?.message)}
            {...register('openingHours.closedReason')}
          />
        </Field>
      </div>

      <div className={styles.days} role="group" aria-label="Giờ theo từng ngày">
        {hoursErrors?.days?.root?.message ? (
          <p role="alert" className={styles.error}>
            {hoursErrors.days.root.message}
          </p>
        ) : null}
        {value.days.map((day, i) => {
          const label = DAY_LABEL[day.day];
          const dayErrors = hoursErrors?.days?.[i];
          return (
            <div
              key={day.day}
              role="group"
              aria-label={label}
              className={styles.day}
              data-closed={day.isOpen ? undefined : ''}
            >
              <span className={styles.rowLabel}>{label}</span>
              <Controller
                control={control}
                name={dayPath(i, 'isOpen')}
                render={({ field }) => (
                  <Switch
                    label={field.value ? 'Mở' : 'Nghỉ'}
                    checked={field.value}
                    onChange={field.onChange}
                    disabled={disabled}
                    className={styles.daySwitch ?? ''}
                  />
                )}
              />
              <div className={styles.dayRest}>
                {day.isOpen ? (
                  <>
                    <Controller
                      control={control}
                      name={dayPath(i, 'custom')}
                      render={({ field }) => (
                        <Select
                          label={`${label}: khung giờ`}
                          className={cx(styles.mode, styles.hideLabel)}
                          options={MODE_OPTIONS}
                          value={field.value ? 'custom' : 'default'}
                          onChange={(next) => {
                            const custom = next === 'custom';
                            // Custom hours start from the common hours.
                            if (custom) {
                              setValue(dayPath(i, 'hours'), { ...value.defaultHours });
                            }
                            field.onChange(custom);
                          }}
                          disabled={disabled}
                        />
                      )}
                    />
                    {day.custom ? (
                      <RangeFields
                        control={control}
                        base={dayPath(i, 'hours')}
                        label={label}
                        range={day.hours}
                        errors={dayErrors?.hours}
                        readOnly={readOnly}
                      />
                    ) : (
                      <span className={styles.inherited}>
                        {value.defaultHours.open} – {value.defaultHours.close}
                      </span>
                    )}
                  </>
                ) : (
                  <TextField
                    label={`${label}: lý do nghỉ`}
                    className={styles.hideLabel}
                    placeholder={value.closedReason || 'Lý do nghỉ (không bắt buộc)'}
                    readOnly={readOnly}
                    {...fieldError(dayErrors?.closedReason?.message)}
                    {...register(dayPath(i, 'closedReason'))}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Field warning={warnings.get('settings.hours')}>
        <TextField
          label={`${SETTINGS_LABEL.hours} (để trống để tự sinh)`}
          {...(hours.trim() && value.configured
            ? {
                hint: 'Đang có chữ nên website bỏ qua giờ tự sinh. Xoá chuỗi này để dùng giờ hoạt động ở trên.',
              }
            : {})}
          readOnly={readOnly}
          {...fieldError(errors.hours?.message)}
          {...register('hours')}
        />
      </Field>
      <p className={styles.preview}>
        <span className="lb-label">Website đang hiện{unsaved ? ' (theo bản đã lưu)' : ''}</span>
        <span className={styles.previewText}>{hoursDisplay || 'Chưa có giờ hoạt động'}</span>
      </p>

      <ConfirmDialog
        open={confirmClear}
        title="Xoá cấu hình giờ hoạt động?"
        body="Website sẽ chỉ hiện chuỗi giờ tuỳ chỉnh (nếu có). Thay đổi có hiệu lực khi bấm Lưu nháp."
        confirmLabel="Xoá cấu hình"
        tone="danger"
        onConfirm={onClear}
        onCancel={() => {
          setConfirmClear(false);
        }}
      />
    </Section>
  );
}
