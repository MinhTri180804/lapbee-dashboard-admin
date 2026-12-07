import { Section } from './Section';
import { SeoFields, SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import styles from './Settings.module.css';

/** Settings of the journey page, above its timeline. */
export function SettingsJourney({ form, readOnly, warnings }: SettingsPanelProps) {
  const text = { form, readOnly, warnings };
  return (
    <>
      <Section title="SEO trang Hành trình" meta="Kết quả tìm kiếm · chia sẻ">
        <SeoFields {...text} title="journeySeoTitle" desc="journeySeoDesc" />
      </Section>
      <Section title="Phần đầu trang" meta="Trang Hành trình">
        <div className={styles.grid}>
          <SettingsText
            {...text}
            name="journeyEyebrow"
            placeholder="vd. Hành trình · 2012 → 2026"
          />
          <SettingsText {...text} name="journeyTitle" />
        </div>
        <SettingsText {...text} name="journeyLead" rows={2} />
      </Section>
      <Section title="Kêu gọi cuối trang" meta="Dưới các mốc">
        <div className={styles.grid}>
          <SettingsText {...text} name="journeyCtaTitle" />
          <SettingsText {...text} name="journeyCta" placeholder="vd. Đặt lịch sửa" />
        </div>
      </Section>
    </>
  );
}
