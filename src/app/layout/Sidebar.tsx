import { ArrowUpRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Fragment, useState } from 'react';
import { NavLink } from 'react-router';
import { useSession } from '@/shared/auth/session-store';
import logoMark from '@/shared/ui/brand/logo-mark.png';
import { visibleNav } from '../nav';
import { PostsTotal, ThemeToggle } from './shell-parts';
import { UserMenu } from './UserMenu';
import styles from './Sidebar.module.css';

const COLLAPSED_KEY = 'lb-admin-sidebar-collapsed';

/** localStorage can throw (privacy modes); the sidebar then just starts expanded. */
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function storeCollapsed(collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(COLLAPSED_KEY, '1');
    else localStorage.removeItem(COLLAPSED_KEY);
  } catch {
    // Not remembered; fine.
  }
}

/** Desktop navigation: a floating dark panel that can fold down to an icon rail. */
export function Sidebar() {
  const { permissions } = useSession();
  const groups = visibleNav(permissions);
  const landingUrl = import.meta.env.VITE_LANDING_URL;
  const [collapsed, setCollapsed] = useState(readCollapsed);

  function toggleCollapsed() {
    setCollapsed((c) => {
      storeCollapsed(!c);
      return !c;
    });
  }

  const FoldIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const foldLabel = collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên';

  return (
    <aside className={[styles.sidebar, collapsed ? styles.collapsed : ''].join(' ').trim()}>
      <div className={styles.brand}>
        <span className={styles.logo}>
          <img src={logoMark} alt="" height={22} />
        </span>
        <span className={styles.brandName}>
          LAP<strong>BEE</strong>
        </span>
      </div>

      {landingUrl ? (
        <a
          href={landingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.site}
          title={collapsed ? 'Xem website' : undefined}
        >
          <span className={styles.siteText}>
            <span className={styles.siteLabel}>Quản trị website</span>
            <span className={styles.siteSub}>Xem website</span>
          </span>
          <ArrowUpRight size={18} className={styles.icon} aria-hidden="true" />
        </a>
      ) : (
        <div className={styles.site}>
          <span className={styles.siteText}>
            <span className={styles.siteLabel}>Quản trị website</span>
          </span>
        </div>
      )}

      <nav className={styles.nav} aria-label="Điều hướng chính">
        {groups.map((g, i) => (
          <Fragment key={g.group}>
            {i > 0 ? <hr className={styles.divider} /> : null}
            <div className={styles.group}>
              <span className={`lb-label ${styles.groupLabel ?? ''}`}>{g.group}</span>
              <ul className={styles.list}>
                {g.items.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        [styles.link, isActive ? styles.active : ''].join(' ').trim()
                      }
                    >
                      <Icon size={20} className={styles.icon} aria-hidden="true" />
                      <span className={styles.text}>{label}</span>
                      {to === '/posts' && <PostsTotal className={styles.count} />}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          </Fragment>
        ))}
      </nav>

      <div className={styles.footer}>
        <ThemeToggle className={styles.action} iconClassName={styles.icon} iconOnly={collapsed} />
        <button
          type="button"
          className={styles.action}
          onClick={toggleCollapsed}
          aria-label={collapsed ? foldLabel : undefined}
          title={collapsed ? foldLabel : undefined}
        >
          <FoldIcon size={18} className={styles.icon} aria-hidden="true" />
          {collapsed ? null : foldLabel}
        </button>
        <UserMenu compact={collapsed} />
      </div>
    </aside>
  );
}
