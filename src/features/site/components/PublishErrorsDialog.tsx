import { Link } from 'react-router';
import type { FieldError } from '@/shared/api/errors';
import { Dialog } from '@/shared/ui';
import { locateError, siteHref } from '../model/adapters';
import { openingHoursPartLabel } from '../model/opening-hours';
import type { ErrorLocation, SettingsForm, SiteDraft } from '../model/types';
import { ITEM_META, SETTINGS_GROUP, SETTINGS_LABEL, TAB_LABEL } from './labels';
import styles from './PublishErrorsDialog.module.css';

export type PublishErrorsDialogProps = {
  open: boolean;
  errors: FieldError[];
  draft: SiteDraft;
  onClose: () => void;
};

/** "Ảnh hero", "Quy trình · Bước 03", "Dải số liệu · 01", "Giờ hoạt động · Thứ 7". */
function settingsFieldLabel(field: string): string {
  const [key, index, ...rest] = field.split('.');
  const name = key as keyof SettingsForm;
  const label = SETTINGS_LABEL[name];
  if (name === 'openingHours') {
    const part = index === undefined ? null : openingHoursPartLabel([index, ...rest]);
    return part ? `${label} · ${part}` : label;
  }
  const numbered =
    index !== undefined && /^\d+$/.test(index)
      ? `${label} ${String(Number(index) + 1).padStart(2, '0')}`
      : label;
  const group = SETTINGS_GROUP[name];
  return group && group !== label ? `${group} · ${numbered}` : numbered;
}

function itemName(loc: ErrorLocation, draft: SiteDraft): string {
  if (loc.kind === 'team') return draft.team.find((m) => m.id === loc.itemId)?.name ?? '';
  if (loc.kind === 'services') {
    return draft.services.find((s) => s.id === loc.itemId)?.title ?? '';
  }
  const t = draft.timeline.find((x) => x.id === loc.itemId);
  return t ? t.title || t.year : '';
}

type Row = { key: string; text: string; to: string | null };

function toRow(e: FieldError, i: number, draft: SiteDraft): Row {
  const loc = locateError(e.path, draft);
  const key = `${e.path}-${String(i)}`;
  if (!loc) return { key, text: e.message, to: null };
  if (loc.kind && loc.itemId) {
    const where = [ITEM_META[loc.kind].section, itemName(loc, draft)].filter(Boolean).join(' · ');
    return { key, text: `${where}: ${e.message}`, to: `/site/${loc.kind}/${loc.itemId}` };
  }
  return {
    key,
    text: `${TAB_LABEL[loc.tab]} · ${settingsFieldLabel(loc.field)}: ${e.message}`,
    to: siteHref(loc),
  };
}

/** Lists `SITE_INVALID` errors, each linking to its tab or item page (P2-7). */
export function PublishErrorsDialog({ open, errors, draft, onClose }: PublishErrorsDialogProps) {
  const rows = errors.map((e, i) => toRow(e, i, draft));
  return (
    <Dialog open={open} title="Chưa xuất bản được" onClose={onClose}>
      <p className={styles.intro}>Sửa các mục sau rồi xuất bản lại.</p>
      <ul className={styles.list}>
        {rows.map((r) => (
          <li key={r.key}>
            {r.to ? (
              <Link to={r.to} className={styles.link} onClick={onClose}>
                {r.text}
              </Link>
            ) : (
              r.text
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
