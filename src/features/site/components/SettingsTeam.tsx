import type { TeamBlock } from '../model/types';
import { Block, BlockTabs, type BlockTabsProps } from './BlockTabs';
import { SeoFields, SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import { EntryList } from './SettingsLists';
import { TeamGrid } from './TeamGrid';
import styles from './Settings.module.css';

/** Team sub-tabs, in landing order, SEO last. */
const BLOCK_TABS: { value: TeamBlock; label: string }[] = [
  { value: 'intro', label: 'Phần đầu trang' },
  { value: 'members', label: 'Thành viên' },
  { value: 'principles', label: 'Nguyên tắc' },
  { value: 'seo', label: 'SEO' },
];

/** The team tab: its settings and its member list, one sub-tab per block. */
export function SettingsTeam(props: SettingsPanelProps & BlockTabsProps<TeamBlock>) {
  const { form, readOnly, warnings, block } = props;
  const text = { form, readOnly, warnings };
  return (
    <BlockTabs
      label="Các khối trang Đội ngũ"
      idPrefix="site-team"
      items={BLOCK_TABS}
      block={block}
      onBlockChange={props.onBlockChange}
      blocksWithErrors={props.blocksWithErrors}
    >
      {block === 'intro' ? (
        <Block hint="Đầu trang Đội ngũ">
          <div className={styles.grid}>
            <SettingsText {...text} name="teamEyebrow" placeholder="vd. Đội ngũ" />
            <SettingsText {...text} name="teamTitle" />
          </div>
          <SettingsText {...text} name="teamLead" rows={2} />
        </Block>
      ) : null}
      {block === 'members' ? (
        <Block hint="Thẻ thành viên · dưới phần đầu trang">
          <TeamGrid />
        </Block>
      ) : null}
      {block === 'principles' ? (
        <Block hint="Tối đa 6 · dưới danh sách thành viên">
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
        </Block>
      ) : null}
      {block === 'seo' ? (
        <Block hint="Kết quả tìm kiếm · chia sẻ trang Đội ngũ">
          <SeoFields {...text} title="teamSeoTitle" desc="teamSeoDesc" />
        </Block>
      ) : null}
    </BlockTabs>
  );
}
