import { useId } from 'react';
import { Dialog } from '@/shared/ui';
import styles from './PostErrors.module.css';

/** One line of the box: "Khối {n}: {message}", with the block to go to when it is still there. */
export type BlockErrorItem = { blockId: string | null; text: string };

/** What a failed save or publish left to show (P4b-9); `title` names which of the two. */
export type PostErrorsView = {
  title: string;
  blocks: BlockErrorItem[];
  other: string[];
};

/** The block errors above the editor (P4b-9); each line puts the caret in its block. */
export function BlockErrorsBox({
  title,
  items,
  onGoTo,
}: {
  title: string;
  items: BlockErrorItem[];
  onGoTo: (blockId: string) => void;
}) {
  const titleId = useId();
  return (
    <div role="alert" aria-labelledby={titleId} className={styles.box}>
      <p id={titleId} className={styles.title}>
        {title}
      </p>
      <ul className={styles.list}>
        {items.map(({ blockId, text }, i) => (
          <li key={`${blockId ?? ''}-${String(i)}`}>
            {blockId ? (
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  onGoTo(blockId);
                }}
              >
                {text}
              </button>
            ) : (
              text
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Errors of no field or block, listed in a dialog like the site's `PublishErrorsDialog`. */
export function PostErrorsDialog({
  open,
  title,
  errors,
  onClose,
}: {
  open: boolean;
  title: string;
  errors: string[];
  onClose: () => void;
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <p className={styles.intro}>Sửa các mục sau rồi thử lại.</p>
      <ul className={styles.dialogList}>
        {errors.map((text, i) => (
          <li key={`${String(i)}-${text}`}>{text}</li>
        ))}
      </ul>
    </Dialog>
  );
}
