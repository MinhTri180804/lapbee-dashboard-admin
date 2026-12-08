import type { ReactNode } from 'react';
import { tabPanelProps, Tabs } from '@/shared/ui';
import type { SiteBlock } from '../model/types';
import styles from './Settings.module.css';

/** Props a tab split into sub-tabs gets from the site page. */
export type BlockTabsProps<B extends SiteBlock> = {
  block: B;
  onBlockChange: (block: B) => void;
  /** Sub-tabs holding a field with an error. */
  blocksWithErrors: ReadonlySet<SiteBlock>;
};

/** The pill sub-tabs of a site page tab, with the panel of the open one. */
export function BlockTabs<B extends SiteBlock>({
  label,
  idPrefix,
  items,
  block,
  onBlockChange,
  blocksWithErrors,
  children,
}: BlockTabsProps<B> & {
  label: string;
  idPrefix: string;
  items: { value: B; label: string }[];
  children: ReactNode;
}) {
  return (
    <>
      <Tabs
        label={label}
        idPrefix={idPrefix}
        variant="pill"
        items={items.map((t) => ({ ...t, marked: blocksWithErrors.has(t.value) }))}
        value={block}
        onChange={(v) => {
          onBlockChange(v as B);
        }}
      />
      <div {...tabPanelProps(idPrefix, block)} className={styles.blockPanel}>
        {children}
      </div>
    </>
  );
}

/** One block: a short note on where it shows, then its fields. */
export function Block({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <div className={styles.block}>
      <p className="lb-label">{hint}</p>
      {children}
    </div>
  );
}
