import { Section } from './Section';
import { SeoFields, SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import { EntryList } from './SettingsLists';
import styles from './Settings.module.css';

/** Settings of the team page, above its member list. */
export function SettingsTeam({ form, readOnly, warnings }: SettingsPanelProps) {
  const text = { form, readOnly, warnings };
  return (
    <>
      <Section title="SEO trang Đội ngũ" meta="Kết quả tìm kiếm · chia sẻ">
        <SeoFields {...text} title="teamSeoTitle" desc="teamSeoDesc" />
      </Section>
      <Section title="Phần đầu trang" meta="Trang Đội ngũ">
        <div className={styles.grid}>
          <SettingsText {...text} name="teamEyebrow" placeholder="vd. Đội ngũ" />
          <SettingsText {...text} name="teamTitle" />
        </div>
        <SettingsText {...text} name="teamLead" rows={2} />
      </Section>
      <Section title="Nguyên tắc" meta="Tối đa 6 · dưới danh sách thành viên">
        <div className={styles.grid}>
          <SettingsText {...text} name="principlesLabel" placeholder="vd. Nguyên tắc" />
          <SettingsText {...text} name="principlesTitle" rows={2} hint="Xuống dòng được" />
        </div>
        <SettingsText {...text} name="principlesIntro" rows={2} />
        <EntryList
          form={form}
          readOnly={readOnly}
          name="principles"
          noun="Nguyên tắc"
          addLabel="Thêm nguyên tắc"
          defaultIcon="check"
          extra={{
            key: 'proof',
            label: 'Dòng bằng chứng',
            placeholder: 'vd. Phiếu báo giá có chữ ký',
          }}
        />
      </Section>
    </>
  );
}
