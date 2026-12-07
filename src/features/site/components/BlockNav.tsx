import { useEffect, useRef, useState, type RefObject } from 'react';
import { cx } from '@/shared/ui/cx';
import styles from './BlockNav.module.css';

export type Block = { id: string; label: string };

/** "01", "02"… the number a block shows in the nav and on its heading. */
export const blockNumber = (i: number) => String(i + 1).padStart(2, '0');

/** Space kept between the sticky nav and a block heading. */
const GAP = 16;

/**
 * The last block whose top has scrolled up to the nav's bottom edge. Follows scrolling only:
 * until the first scroll the first block is current.
 */
function useCurrentBlock(
  ids: readonly string[],
  nav: RefObject<HTMLElement | null>,
): string | null {
  const [current, setCurrent] = useState<string | null>(ids[0] ?? null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (nav.current?.getBoundingClientRect().bottom ?? 0) + GAP + 1;
      let found = ids[0] ?? null;
      for (const id of ids) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) found = id;
      }
      setCurrent(found);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ids, nav]);
  return current;
}

/** Sticky, numbered jump links to the blocks of a long settings tab. */
export function BlockNav({ label, blocks }: { label: string; blocks: readonly Block[] }) {
  const [ids] = useState(() => blocks.map((b) => b.id));
  const nav = useRef<HTMLElement>(null);
  const current = useCurrentBlock(ids, nav);
  /** Scrolls the block's heading to just under the nav, whatever height the nav wraps to. */
  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // Once scrolled the nav sticks at the top, so its height (not where it is now) is what
    // the heading has to clear; it changes as the nav wraps.
    const navHeight = nav.current?.offsetHeight ?? 0;
    el.style.scrollMarginTop = `${String(navHeight + GAP)}px`;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <nav ref={nav} className={styles.nav} aria-label={label}>
      <span className={styles.title}>Đi tới khối</span>
      <ol className={styles.list}>
        {blocks.map((b, i) => (
          <li key={b.id}>
            <button
              type="button"
              className={cx(styles.link, current === b.id && styles.current)}
              aria-current={current === b.id ? 'location' : undefined}
              onClick={() => {
                jump(b.id);
              }}
            >
              <span className={styles.no} aria-hidden="true">
                {blockNumber(i)}
              </span>
              {b.label}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
