import { useId } from 'react';
import { Card, Select, Switch, TextField } from '@/shared/ui';
import { cx } from '@/shared/ui/cx';
import type { PostForm } from '../model/adapters';
import styles from './PublishCard.module.css';

export type PublishValues = Pick<PostForm, 'date' | 'categoryId' | 'featured' | 'noindex'>;

export type PublishCardProps = {
  values: PublishValues;
  /** `null` when the list can't be shown (no `category.read`, or it failed to load). */
  categories: readonly { id: string; name: string }[] | null;
  /** The post's current category name, shown read only when `categories` is null. */
  categoryName: string | null;
  onChange: (patch: Partial<PublishValues>) => void;
  readOnly: boolean;
  errors?: { date?: string | undefined; categoryId?: string | undefined };
};

const NO_CATEGORY = 'Chưa chọn chuyên mục';

/** "Xuất bản" card (P4b-4): date, category, featured and noindex; status changes only by buttons. */
export function PublishCard({
  values,
  categories,
  categoryName,
  onChange,
  readOnly,
  errors,
}: PublishCardProps) {
  const titleId = useId();
  const options = [
    { value: '', label: NO_CATEGORY },
    ...(categories ?? []).map((c) => ({ value: c.id, label: c.name })),
  ];
  // A category missing from the list (just deleted) still shows under its name.
  if (values.categoryId && !options.some((o) => o.value === values.categoryId)) {
    options.push({ value: values.categoryId, label: categoryName ?? values.categoryId });
  }
  return (
    <section aria-labelledby={titleId}>
      <Card padding={16} className={cx(styles.card)}>
        <h3 id={titleId} className={styles.title}>
          Xuất bản
        </h3>
        <TextField
          label="Ngày đăng"
          type="date"
          value={values.date}
          disabled={readOnly}
          {...(errors?.date ? { error: errors.date } : {})}
          onChange={(e) => {
            onChange({ date: e.target.value });
          }}
        />
        <div className={styles.field}>
          {categories ? (
            <Select
              label="Chuyên mục"
              options={options}
              value={values.categoryId ?? ''}
              disabled={readOnly}
              onChange={(v) => {
                onChange({ categoryId: v || null });
              }}
            />
          ) : (
            <TextField
              label="Chuyên mục"
              value={values.categoryId ? (categoryName ?? values.categoryId) : NO_CATEGORY}
              readOnly
            />
          )}
          {errors?.categoryId ? <p className={styles.error}>{errors.categoryId}</p> : null}
        </div>
        <Switch
          label="Ghim lên đầu trang Bài đăng"
          checked={values.featured}
          disabled={readOnly}
          onChange={(featured) => {
            onChange({ featured });
          }}
        />
        <Switch
          label="Ẩn khỏi Google"
          checked={values.noindex}
          disabled={readOnly}
          onChange={(noindex) => {
            onChange({ noindex });
          }}
        />
      </Card>
    </section>
  );
}
