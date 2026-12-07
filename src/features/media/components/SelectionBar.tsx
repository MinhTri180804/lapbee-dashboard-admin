import { Button } from '@/shared/ui';
import styles from './SelectionBar.module.css';

export const MAX_SELECTION = 100;
const NO_MOVE = 'Bạn không có quyền chuyển ảnh';
const NO_SELECT_ALL = 'Mở một thư mục để chọn tất cả ảnh trong đó';

export type SelectionBarProps = {
  count: number;
  canMove: boolean;
  /** A folder is open: "Chọn tất cả" checks its loaded images (up to the cap). */
  canSelectAll: boolean;
  /** Every image "Chọn tất cả" would check is checked already. */
  allChecked: boolean;
  onSelectAll: () => void;
  onMove: () => void;
  onClear: () => void;
};

/**
 * The bulk actions (P3-5). Always shown so the grid does not jump when the first image is
 * checked; its actions stay off until at least one is.
 */
export function SelectionBar({
  count,
  canMove,
  canSelectAll,
  allChecked,
  onSelectAll,
  onMove,
  onClear,
}: SelectionBarProps) {
  const none = count === 0;
  return (
    <div
      className={styles.bar}
      role="region"
      aria-label="Ảnh đã chọn"
      data-empty={none || undefined}
    >
      <span className={styles.count} aria-live="polite">
        {none ? 'Chưa chọn ảnh nào' : `${String(count)} ảnh đã chọn`}
      </span>
      {count >= MAX_SELECTION && (
        <span className={styles.limit}>Chọn tối đa {MAX_SELECTION} ảnh một lần.</span>
      )}
      <div className={styles.actions}>
        <Button
          variant="ghost"
          size="sm"
          disabled={!canSelectAll || allChecked}
          title={canSelectAll ? undefined : NO_SELECT_ALL}
          onClick={onSelectAll}
        >
          Chọn tất cả
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canMove || none}
          title={canMove ? undefined : NO_MOVE}
          onClick={onMove}
        >
          Chuyển ảnh tới…
        </Button>
        <Button variant="ghost" size="sm" disabled={none} onClick={onClear}>
          Bỏ chọn
        </Button>
      </div>
    </div>
  );
}
