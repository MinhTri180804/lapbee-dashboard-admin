import { ArrowRight, ArrowUpRight, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useSession } from '@/shared/auth/session-store';
import { Wordmark } from '@/shared/ui';
import { visibleNav } from '../nav';
import { initials, PostsTotal, ThemeToggle, useSignOut } from './shell-parts';
import styles from './MobileNav.module.css';

export type MobileNavProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Tablet and phone frame: a slim header; the menu button opens the whole navigation
 * full-screen under it. The page behind is made inert by the shell while it is open.
 */
export function MobileNav({ open, onOpenChange }: MobileNavProps) {
  const { user, permissions } = useSession();
  const groups = visibleNav(permissions);
  const landingUrl = import.meta.env.VITE_LANDING_URL;
  const { signOut, pending } = useSignOut();
  const { pathname } = useLocation();
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Any navigation (a link here, back/forward) closes the menu.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    onOpenChange(false);
  }, [pathname, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onOpenChange(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
    };
  }, [open, onOpenChange]);

  const sub = permissions.includes('*') ? 'Super admin' : user?.email;

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link to="/" className={styles.home} aria-label="LAPBEE — trang đầu">
          <Wordmark size={19} inverse />
        </Link>
        <div className={styles.tools}>
          <ThemeToggle iconOnly className={styles.round} />
          <button
            ref={toggleRef}
            type="button"
            className={[styles.round, styles.menuBtn].join(' ')}
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              onOpenChange(!open);
            }}
          >
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div ref={panelRef} id={panelId} className={styles.panel} hidden={!open}>
        <nav className={styles.nav} aria-label="Điều hướng chính">
          {groups.map((g) => (
            <div key={g.group} className={styles.group}>
              <span className={`lb-label ${styles.groupLabel ?? ''}`}>{g.group}</span>
              <ul className={styles.list}>
                {g.items.map(({ to, label, hint }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      className={({ isActive }) =>
                        [styles.item, isActive ? styles.active : ''].join(' ').trim()
                      }
                      onClick={() => {
                        onOpenChange(false);
                      }}
                    >
                      {({ isActive }) => (
                        <>
                          <span className={styles.text}>
                            <span className={styles.title}>
                              <span className={styles.mark}>{label}</span>
                              {to === '/posts' && <PostsTotal className={styles.count} />}
                            </span>
                            <span className={styles.hint} aria-hidden="true">
                              {isActive ? 'Bạn đang ở đây' : hint}
                            </span>
                          </span>
                          <span className={styles.arrow} aria-hidden="true">
                            <ArrowRight size={18} />
                          </span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {user ? (
          <section className={styles.account} aria-label="Tài khoản">
            <span className={`lb-label ${styles.status ?? ''}`}>
              <span className={styles.dot} aria-hidden="true" />
              Đang đăng nhập
            </span>
            <div className={styles.who}>
              <span className={styles.avatar} aria-hidden="true">
                {initials(user.name)}
              </span>
              <span className={styles.whoText}>
                <span className={styles.name}>{user.name}</span>
                <span className={styles.sub}>{sub}</span>
              </span>
            </div>
            <div className={styles.buttons}>
              <Link
                to="/account"
                className={styles.btnGhost}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                <UserRound size={18} aria-hidden="true" />
                Tài khoản
              </Link>
              {landingUrl ? (
                <a
                  href={landingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.btnBrand}
                >
                  Xem website
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              ) : null}
            </div>
            <button type="button" className={styles.logout} onClick={signOut} disabled={pending}>
              <LogOut size={16} aria-hidden="true" />
              Đăng xuất
            </button>
          </section>
        ) : null}
      </div>
    </header>
  );
}
