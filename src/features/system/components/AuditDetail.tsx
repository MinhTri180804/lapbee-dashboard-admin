import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDateTime } from '@/shared/lib/format-date';
import { Dialog, IconButton, useNarrowPanel } from '@/shared/ui';
import type { AuditItem } from '../model/adapters';
import { auditActionLabel } from '../model/audit-actions';
import styles from './AuditDetail.module.css';
import { DataTree } from './DataTree';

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
