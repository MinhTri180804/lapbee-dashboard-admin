import { LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '@/shared/auth/session-store';
import { initials, useSignOut } from './shell-parts';
import styles from './UserMenu.module.css';

/** `compact`: avatar only (the folded sidebar); the menu then opens wider than the rail. */
export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { user, permissions } = useSession();
  const { signOut: leave, pending } = useSignOut();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const sub = permissions.includes('*') ? 'Super admin' : user.email;

  function signOut() {
    setOpen(false);
    leave();
  }

  return (
    <div ref={rootRef} className={[styles.root, compact ? styles.compact : ''].join(' ').trim()}>
      {open ? (
        <div id={menuId} role="menu" aria-label="Tài khoản" className={styles.menu}>
          <Link
            to="/account"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              setOpen(false);
            }}
          >
            <UserRound size={16} aria-hidden="true" />
            Tài khoản
          </Link>
          <button
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={signOut}
            disabled={pending}
          >
            <LogOut size={16} aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label={`Tài khoản: ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={compact ? user.name : undefined}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <span className={styles.avatar} aria-hidden="true">
          {initials(user.name)}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{user.name}</span>
          <span className={styles.sub}>{sub}</span>
        </span>
      </button>
    </div>
  );
}
