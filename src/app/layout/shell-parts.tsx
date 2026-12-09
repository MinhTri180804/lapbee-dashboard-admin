import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLogout } from '@/features/auth';
import { usePostsTotal } from '@/features/posts';
import { useCan } from '@/shared/auth/permissions';
import {
  applyTheme,
  getThemeStorage,
  persistTheme,
  readStoredTheme,
  resolveInitialTheme,
  type Theme,
} from '@/shared/theme/theme';

/** The theme already applied by `public/theme-init.js`, else the stored or system one. */
function currentTheme(): Theme {
  const applied = document.documentElement.dataset.theme;
  if (applied === 'light' || applied === 'dark') return applied;
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return resolveInitialTheme(readStoredTheme(getThemeStorage()), prefersDark);
}

/**
 * Switches light/dark. With `iconOnly` the label moves to `aria-label` (mobile header);
 * otherwise it is a row with icon and text (sidebar).
 */
export function ThemeToggle({
  className,
  iconClassName,
  iconOnly = false,
}: {
  className?: string | undefined;
  iconClassName?: string | undefined;
  iconOnly?: boolean;
}) {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const Icon = next === 'dark' ? Moon : Sun;
  const label = next === 'dark' ? 'Giao diện tối' : 'Giao diện sáng';

  function toggle() {
    applyTheme(next);
    persistTheme(next, getThemeStorage());
    setTheme(next);
  }

  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
    >
      <Icon size={18} className={iconClassName} aria-hidden="true" />
      {iconOnly ? null : label}
    </button>
  );
}

/** P4-9: the post total next to "Bài đăng", asked for only with `post.read`. */
export function PostsTotal({ className }: { className?: string | undefined }) {
  const total = usePostsTotal(useCan('post.read'));
  if (total === undefined) return null;
  return (
    <>
      <span className={className} aria-hidden="true">
        {total}
      </span>
      <span className="lb-sr-only">{`, ${String(total)} bài`}</span>
    </>
  );
}

/** First letters of the first and last words: "Nguyễn Minh Khoa" → "NK". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const letters = [first, last].map((w) => (w ? (Array.from(w)[0] ?? '') : '')).join('');
  return letters.toLocaleUpperCase('vi') || '?';
}

/** Logs out (locally whatever the server says) and always leaves for /login. */
export function useSignOut() {
  const logout = useLogout();
  const navigate = useNavigate();
  function signOut() {
    void logout
      .mutateAsync()
      .catch(() => undefined)
      .finally(() => {
        void navigate('/login', { replace: true });
      });
  }
  return { signOut, pending: logout.isPending };
}
