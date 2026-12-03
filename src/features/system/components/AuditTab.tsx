import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useCan } from '@/shared/auth/permissions';
import { formatDateTime } from '@/shared/lib/format-date';
import { lastPage, rangeLabel } from '@/shared/lib/pagination';
import { DataTable, IconButton, Spinner, type DataTableColumn } from '@/shared/ui';
import { useUserNames, useUserOptions } from '@/shared/users';
import { useAuditLogs } from '../hooks/use-audit-logs';
import { AUDIT_PER_PAGE, type AuditItem } from '../model/adapters';
import { auditActionLabel } from '../model/audit-actions';
import { auditFiltersFromSearch, isReversedRange } from '../model/audit-search';
import { AuditDetail } from './AuditDetail';
import { AuditFilters, type AuditFilterChange } from './AuditFilters';
import styles from './AuditTab.module.css';

const SHORT_ID = 8;

/**
 * System · audit log (P5-6, P5-7). Filters and page live in the URL next to `tab`, which this
 * tab never touches. A reversed date range is reported and not sent; the table is hidden until
 * the range is fixed, so it never shows results that do not match the filters on screen.
 * Assumes `audit.read`; the page hides the tab otherwise.
 */
export function AuditTab() {
  const [sp, setSp] = useSearchParams();
  const canReadUsers = useCan('user.read');
  const filters = auditFiltersFromSearch(sp, { canReadUsers });
  const reversed = isReversedRange(filters);
  const list = useAuditLogs(filters, !reversed);
  const names = useUserNames();
  const users = useUserOptions();
  const [open, setOpen] = useState<AuditItem | null>(null);
  /** The row button that opened the panel; focus goes back to it on close. */
  const opener = useRef<HTMLButtonElement | null>(null);

  const closePanel = () => {
    setOpen(null);
    opener.current?.focus();
    opener.current = null;
  };

  /**
   * Writes the given filters, keeps the rest of the URL, and starts again on page 1. Date
   * changes replace the history entry: a browser fires one per typed digit of the year.
   */
  const filter = (change: AuditFilterChange) => {
    setOpen(null);
    const replace = 'from' in change || 'to' in change;
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of ['actor', 'action', 'from', 'to'] as const) {
          if (!(key in change)) continue;
          const value = change[key];
          if (value) next.set(key, value);
          else next.delete(key);
        }
        next.delete('page');
        return next;
      },
      { replace },
    );
  };

  const goPage = (page: number) => {
    setOpen(null);
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      if (page > 1) next.set('page', String(page));
      else next.delete('page');
      return next;
    });
  };

  const actorOf = (item: AuditItem, full = false): ReactNode => {
    if (item.actorId === null) return 'Hệ thống';
    const name = names.get(item.actorId);
    if (name) return name;
    return (
      <span className={styles.mono}>{full ? item.actorId : item.actorId.slice(0, SHORT_ID)}</span>
    );
  };

  const columns: DataTableColumn<AuditItem>[] = [
    {
      key: 'createdAt',
      header: 'Thời điểm',
      mono: true,
      render: (item) => (
        <button
          type="button"
          className={styles.open}
          aria-label={`Xem chi tiết: ${auditActionLabel(item.action)}, ${formatDateTime(item.createdAt)}`}
          aria-expanded={open?.id === item.id}
          onClick={(e) => {
            opener.current = e.currentTarget;
            setOpen(item);
          }}
        >
          {formatDateTime(item.createdAt)}
        </button>
      ),
    },
    { key: 'actor', header: 'Người thực hiện', render: (item) => actorOf(item) },
    {
      key: 'action',
      header: 'Hành động',
      render: (item) => {
        const label = auditActionLabel(item.action);
        return label === item.action ? (
          <span className={styles.mono}>{item.action}</span>
        ) : (
          <span className={styles.action}>
            <span>{label}</span>
            <span className={styles.raw}>{item.action}</span>
          </span>
        );
      },
    },
    {
      key: 'target',
      header: 'Đối tượng',
      render: (item) => `${item.targetType} #${item.targetId.slice(0, SHORT_ID)}`,
    },
    { key: 'ip', header: 'IP', mono: true, render: (item) => item.ip },
  ];

  const data = list.data;
  const pages = data ? lastPage(data.total, AUDIT_PER_PAGE) : 1;
  const pastEnd = data !== undefined && data.total > 0 && filters.page > pages;

  let body: ReactNode;
  if (reversed) {
    body = null;
  } else if (data === undefined) {
    body = list.isError ? (
      <p role="alert" className={styles.failed}>
        Không tải được nhật ký. Thử lại sau.
      </p>
    ) : (
      <Spinner />
    );
  } else {
    body = (
      <div className={styles.list} data-stale={list.isPlaceholderData ? 'true' : undefined}>
        <DataTable
          columns={columns}
          rows={pastEnd ? [] : data.items}
          rowKey={(item) => item.id}
          empty={pastEnd ? 'Không có hoạt động ở trang này.' : 'Không có hoạt động nào phù hợp.'}
        />
        <div className={styles.footer}>
          <span className="lb-label">
            {rangeLabel(filters.page, data.total, AUDIT_PER_PAGE, 'mục')}
          </span>
          <div className={styles.pager}>
            <IconButton
              icon={ChevronLeft}
              label="Trang trước"
              disabled={filters.page <= 1}
              onClick={() => {
                goPage(Math.min(filters.page - 1, pages));
              }}
            />
            <IconButton
              icon={ChevronRight}
              label="Trang sau"
              disabled={filters.page >= pages}
              onClick={() => {
                goPage(filters.page + 1);
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <AuditFilters
        filters={filters}
        rawDates={{ from: sp.get('from') ?? '', to: sp.get('to') ?? '' }}
        users={users}
        canReadUsers={canReadUsers}
        rangeError={reversed}
        onChange={filter}
      />
      <div className={styles.layout} data-open={open ? 'true' : undefined}>
        <div className={styles.main}>{body}</div>
        {open ? (
          <AuditDetail key={open.id} item={open} actor={actorOf(open, true)} onClose={closePanel} />
        ) : null}
      </div>
    </div>
  );
}
