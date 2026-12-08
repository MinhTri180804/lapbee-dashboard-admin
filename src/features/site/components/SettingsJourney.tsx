import type { JourneyBlock } from '../model/types';
import { Block, BlockTabs, type BlockTabsProps } from './BlockTabs';
import { SeoFields, SettingsText } from './SettingsFields';
import type { SettingsPanelProps } from './SettingsGeneral';
import { TimelineList } from './TimelineList';
import styles from './Settings.module.css';

/** Journey sub-tabs, in landing order, SEO last. */
const BLOCK_TABS: { value: JourneyBlock; label: string }[] = [
  { value: 'intro', label: 'Phần đầu trang' },
  { value: 'milestones', label: 'Các mốc' },
  { value: 'cta', label: 'Kêu gọi cuối trang' },
  { value: 'seo', label: 'SEO' },
];

/** The journey tab: its settings and its timeline, one sub-tab per block. */
export function SettingsJourney(props: SettingsPanelProps & BlockTabsProps<JourneyBlock>) {
  const { form, readOnly, warnings, block } = props;
  const text = { form, readOnly, warnings };
  return (
    <BlockTabs
      label="Các khối trang Hành trình"
      idPrefix="site-journey"
      items={BLOCK_TABS}
      block={block}
      onBlockChange={props.onBlockChange}
      blocksWithErrors={props.blocksWithErrors}
    >
      {block === 'intro' ? (
        <Block hint="Đầu trang Hành trình">
          <div className={styles.grid}>
            <SettingsText
              {...text}
              name="journeyEyebrow"
              placeholder="vd. Hành trình · 2012 → 2026"
            />
            <SettingsText {...text} name="journeyTitle" />
          </div>
          <SettingsText {...text} name="journeyLead" rows={2} />
        </Block>
      ) : null}
      {block === 'milestones' ? (
        <Block hint="Các mốc theo năm · dưới phần đầu trang">
          <TimelineList />
        </Block>
      ) : null}
      {block === 'cta' ? (
        <Block hint="Dưới các mốc">
          <div className={styles.grid}>
            <SettingsText {...text} name="journeyCtaTitle" />
            <SettingsText {...text} name="journeyCta" placeholder="vd. Đặt lịch sửa" />
          </div>
        </Block>
      ) : null}
      {block === 'seo' ? (
        <Block hint="Kết quả tìm kiếm · chia sẻ trang Hành trình">
          <SeoFields {...text} title="journeySeoTitle" desc="journeySeoDesc" />
        </Block>
      ) : null}
    </BlockTabs>
  );
}
