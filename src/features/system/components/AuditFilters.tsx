import { Select, TextField } from '@/shared/ui';
import type { UserOption } from '@/shared/users';
import type { AuditFilters as Filters } from '../model/adapters';
import { AUDIT_ACTIONS } from '../model/audit-actions';
import styles from './AuditFilters.module.css';

export const NO_USER_READ = 'Cần quyền xem người dùng để lọc theo người';
export const RANGE_ERROR = 'Ngày bắt đầu phải trước ngày kết thúc.';

const ACTION_OPTIONS = [
  { value: '', label: 'Tất cả hành động' },
  ...AUDIT_ACTIONS.map((a) => ({ value: a.action, label: a.label })),
];

export type AuditFilterChange = Partial<Pick<Filters, 'actor' | 'action' | 'from' | 'to'>>;

export type AuditFiltersProps = {
  filters: Filters;
  /**
   * The date inputs' raw URL values. A year still being typed (0002-12-03) is kept here so the
   * input does not reset, while `filters` treats it as no filter.
   */
  rawDates: { from: string; to: string };
  /** Users for the actor picker; `null` while unavailable. */
  users: UserOption[] | null;
  canReadUsers: boolean;
  rangeError: boolean;
  onChange: (change: AuditFilterChange) => void;
};

/** P5-6: actor, action and a date range. Every value lives in the URL. */
export function AuditFilters({
  filters,
  rawDates,
  users,
  canReadUsers,
  rangeError,
  onChange,
}: AuditFiltersProps) {
  const actorOptions = [
    { value: '', label: 'Tất cả người thực hiện' },
    ...(users ?? []).map((u) => ({ value: u.id, label: u.name })),
  ];
  // An actor from the URL the list does not know (or cannot load) still shows as selected.
  if (filters.actor && !actorOptions.some((o) => o.value === filters.actor)) {
    actorOptions.push({ value: filters.actor, label: filters.actor.slice(0, 8) });
  }

  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <div className={styles.field} title={canReadUsers ? undefined : NO_USER_READ}>
          <Select
            label="Người thực hiện"
            options={actorOptions}
            value={filters.actor ?? ''}
            disabled={!canReadUsers}
            onChange={(v) => {
              onChange({ actor: v || null });
            }}
          />
        </div>
        <div className={styles.field}>
          <Select
            label="Hành động"
            options={ACTION_OPTIONS}
            value={filters.action ?? ''}
            onChange={(v) => {
              onChange({ action: v || null });
            }}
          />
        </div>
        <TextField
          className={styles.date}
          type="date"
          label="Từ ngày"
          value={rawDates.from}
          max={filters.to ?? undefined}
          onChange={(e) => {
            onChange({ from: e.target.value || null });
          }}
        />
        <TextField
          className={styles.date}
          type="date"
          label="Đến ngày"
          value={rawDates.to}
          min={filters.from ?? undefined}
          onChange={(e) => {
            onChange({ to: e.target.value || null });
          }}
        />
      </div>
      {rangeError ? (
        <p role="alert" className={styles.error}>
          {RANGE_ERROR}
        </p>
      ) : null}
    </div>
  );
}
