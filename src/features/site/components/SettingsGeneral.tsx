import { useWatch, type UseFormReturn } from 'react-hook-form';
import { CharCount, TextArea, TextField } from '@/shared/ui';
import type { SettingsForm } from '../model/types';
import { SETTINGS_LABEL, SETTINGS_PLACEHOLDER } from './labels';
import { OpeningHoursFields } from './OpeningHoursFields';
import { Field, fieldError, Section } from './Section';
import styles from './Settings.module.css';

export type SettingsPanelProps = {
  form: UseFormReturn<SettingsForm>;
  readOnly: boolean;
  /** Server warnings keyed by path, e.g. `settings.seoTitle`. */
  warnings: Map<string, string>;
};

const CONTACT = ['name', 'phone', 'email'] as const;

export type SettingsGeneralProps = SettingsPanelProps & {
  /** `hoursDisplay` of the saved draft. */
  hoursDisplay: string;
};

export function SettingsGeneral({ form, readOnly, warnings, hoursDisplay }: SettingsGeneralProps) {
  const { register, control, formState } = form;
  const { errors } = formState;
  const [seoTitle, seoDesc] = useWatch({ control, name: ['seoTitle', 'seoDesc'] });
  const warn = (name: keyof SettingsForm) => warnings.get(`settings.${name}`);

  return (
    <>
      <Section title="Liên hệ" meta="Header · Footer · Đặt lịch">
        <div className={styles.grid}>
          {CONTACT.map((name) => (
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
        <Field warning={warn('address')}>
          <TextField
            label={SETTINGS_LABEL.address}
            placeholder={SETTINGS_PLACEHOLDER.address}
            readOnly={readOnly}
            {...fieldError(errors.address?.message)}
            {...register('address')}
          />
        </Field>
      </Section>
      <OpeningHoursFields
        form={form}
        readOnly={readOnly}
        warnings={warnings}
        hoursDisplay={hoursDisplay}
      />
      <Section title="SEO mặc định" meta="Dùng khi trang chưa có mô tả riêng">
        <Field warning={warn('seoTitle')} extra={<CharCount value={seoTitle} max={60} />}>
          <TextField
            label={SETTINGS_LABEL.seoTitle}
            placeholder={SETTINGS_PLACEHOLDER.seoTitle}
            readOnly={readOnly}
            {...fieldError(errors.seoTitle?.message)}
            {...register('seoTitle')}
          />
        </Field>
        <Field warning={warn('seoDesc')} extra={<CharCount value={seoDesc} max={160} />}>
          <TextArea
            label={SETTINGS_LABEL.seoDesc}
            placeholder={SETTINGS_PLACEHOLDER.seoDesc}
            rows={3}
            readOnly={readOnly}
            {...fieldError(errors.seoDesc?.message)}
            {...register('seoDesc')}
          />
        </Field>
      </Section>
    </>
  );
}
