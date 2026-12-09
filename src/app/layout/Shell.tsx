import { useCallback, useState } from 'react';
import { Outlet } from 'react-router';
import { useMediaQuery } from '@/shared/ui/use-media-query';
import { useIdleWarning } from '../use-idle-warning';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';
import styles from './Shell.module.css';

/** Tablet and narrower: a top header with a full-screen menu instead of the sidebar. */
export const COMPACT_SHELL_QUERY = '(max-width: 1023px)';

/** Authenticated frame: sidebar (or mobile header) + routed page. */
export function Shell() {
  useIdleWarning();
  const compact = useMediaQuery(COMPACT_SHELL_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);
  const onMenuChange = useCallback((open: boolean) => {
    setMenuOpen(open);
  }, []);
  const covered = compact && menuOpen;

  return (
    <div className={[styles.shell, compact ? styles.compact : ''].join(' ').trim()}>
      {compact ? <MobileNav open={menuOpen} onOpenChange={onMenuChange} /> : <Sidebar />}
      <main className={styles.main} inert={covered}>
        <Outlet />
      </main>
    </div>
  );
}
