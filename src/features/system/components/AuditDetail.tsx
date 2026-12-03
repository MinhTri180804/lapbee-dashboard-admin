import { X } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';
import { formatDateTime } from '@/shared/lib/format-date';
import { Dialog, IconButton } from '@/shared/ui';
import type { AuditItem } from '../index';
import { auditActionLabel } from '../model/audit-actions';
import styles from './AuditDetail.module.css';
import { DataTree } from './DataTree';

/** Below this width the panel is a dialog instead of a column next to the table. */
const NARROW_QUERY = '(max-width: 1199px)';

function subscribeNarrow(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const mq = window.matchMedia(NARROW_QUERY);
  mq.addEventListener('change', onChange);
  return () => {
    mq.removeEventListener('change', onChange);
  };
}

function isNarrow(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_QUERY).matches;
}

function useNarrowPanel(): boolean {
  return useSyncExternalStore(subscribeNarrow, isNarrow, () => false);
}

export type AuditDetailProps = {
  item: AuditItem;
  /** The actor as the table shows it: a name, "Hệ thống", or the id. */
  actor: ReactNode;
  onClose: () => void;
};

function Fields({ item, actor }: { item: AuditItem; actor: ReactNode }) {
  return (
    <dl className={styles.fields}>
      <dt>Thời điểm</dt>
      <dd className={styles.mono}>{formatDateTime(item.createdAt)}</dd>
      <dt>Người thực hiện</dt>
      <dd>{actor}</dd>
      <dt>Hành động</dt>
      <dd className={styles.mono}>{item.action}</dd>
      <dt>Đối tượng</dt>
      <dd>
        {item.targetType} <span className={styles.mono}>{item.targetId}</span>
      </dd>
      <dt>IP</dt>
      <dd className={styles.mono}>{item.ip}</dd>
      <dt>User agent</dt>
      <dd className={styles.wrap}>{item.userAgent}</dd>
      <dt>Dữ liệu</dt>
      <dd className={styles.data}>
        <DataTree value={item.data} />
      </dd>
    </dl>
  );
}

/** P5-7: one audit entry in full. A right column on wide screens, a dialog on narrow ones. */
export function AuditDetail({ item, actor, onClose }: AuditDetailProps) {
  const narrow = useNarrowPanel();
  const title = auditActionLabel(item.action);

  if (narrow) {
    return (
      <Dialog open title={title} size="wide" onClose={onClose}>
        <Fields item={item} actor={actor} />
      </Dialog>
    );
  }
  return (
    <aside className={styles.panel} aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        <IconButton icon={X} label="Đóng" size="sm" onClick={onClose} />
      </div>
      <Fields item={item} actor={actor} />
    </aside>
  );
}
