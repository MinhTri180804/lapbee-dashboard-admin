import { SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import styles from './Settings.module.css';

/** Heading, intro and button of the home page services block. */
export function SettingsServices({ form, readOnly, warnings }: SettingsPanelProps) {
  const text = { form, readOnly, warnings };
  return (
    <>
      <div className={styles.grid}>
        <SettingsText {...text} name="servicesTitle" placeholder="vd. Dịch vụ" />
        <SettingsText {...text} name="servicesCta" placeholder="vd. Nhận báo giá" />
      </div>
      <SettingsText {...text} name="servicesIntro" rows={2} />
    </>
  );
}
