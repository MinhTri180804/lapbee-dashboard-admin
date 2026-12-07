import { Section } from './Section';
import { SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import styles from './Settings.module.css';

/** Heading of the services block on the home page, above the service cards. */
export function SettingsServices({ form, readOnly, warnings }: SettingsPanelProps) {
  const text = { form, readOnly, warnings };
  return (
    <Section title="Khối Dịch vụ" meta="Tiêu đề khối · trang chủ">
      <div className={styles.grid}>
        <SettingsText {...text} name="servicesTitle" placeholder="vd. Dịch vụ" />
        <SettingsText {...text} name="servicesCta" placeholder="vd. Nhận báo giá" />
      </div>
      <SettingsText {...text} name="servicesIntro" rows={2} />
    </Section>
  );
}
