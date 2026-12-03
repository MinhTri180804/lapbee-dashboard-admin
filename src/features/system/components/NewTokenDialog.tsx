import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, useToast } from '@/shared/ui';
import styles from './NewTokenDialog.module.css';

export type NewTokenDialogProps = {
  /** The one-time value; `null` while closed. Never stored anywhere else. */
  token: string | null;
  onClose: () => void;
};

/** Shows a freshly created token once. Closing in any way hands control back so it is dropped. */
export function NewTokenDialog({ token, onClose }: NewTokenDialogProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  const copy = async () => {
    if (token === null) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      toast.show({ kind: 'error', title: 'Không chép được. Hãy chọn và chép thủ công.' });
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  };

  const close = () => {
    setCopied(false);
    onClose();
  };

  return (
    <Dialog
      open={token !== null}
      title="Token mới"
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={() => void copy()}>
            {copied ? 'Đã chép' : 'Sao chép'}
          </Button>
          <Button variant="primary" onClick={close}>
            Xong
          </Button>
        </>
      }
    >
      {token === null ? null : (
        <div className={styles.body}>
          <p className={styles.note}>
            Chép token vào cấu hình landing ngay. Sau khi đóng sẽ không xem lại được.
          </p>
          <input
            ref={inputRef}
            readOnly
            aria-label="Token"
            className={styles.value}
            value={token}
            spellCheck={false}
            autoComplete="off"
            onFocus={(e) => {
              e.currentTarget.select();
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
