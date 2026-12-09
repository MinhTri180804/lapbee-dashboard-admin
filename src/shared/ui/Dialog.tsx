import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton';
import styles from './Dialog.module.css';

export type DialogProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  /**
   * `wide` (720px) for a detail form; `large` (960px) for a detail with a big preview; `full` (up to 1200px, nearly the whole viewport height,
   * whole screen on a phone) for a browser with its own scrolling regions; default 480px.
   */
  size?: 'default' | 'wide' | 'large' | 'full';
};

export function Dialog({ open, title, onClose, children, footer, size = 'default' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
    } else if (!open && el.open) {
      el.close();
      returnFocus.current?.focus();
      returnFocus.current = null;
    }
  }, [open]);

  // Restore focus if the dialog unmounts while open.
  useEffect(
    () => () => {
      returnFocus.current?.focus();
    },
    [],
  );

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-size={size === 'default' ? undefined : size}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Events from a nested dialog bubble through the React tree; ignore them.
        if (e.target !== e.currentTarget) return;
        // `open` prop stays the source of truth.
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        // Browsers can close a dialog without a cancelable `cancel`; the prop still says open.
        if (open) onClose();
      }}
    >
      <div className={styles.panel}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.body}>{children}</div>
        {footer ? <div className={styles.footer}>{footer}</div> : null}
        {/* Last in DOM order so showModal() still focuses the first field of the body; it sits
            in the header corner visually. */}
        <IconButton icon={X} label="Đóng" size="sm" className={styles.close} onClick={onClose} />
      </div>
    </dialog>
  );
}
