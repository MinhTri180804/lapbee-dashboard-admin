import { useId } from 'react';
import { landingHost } from '../model/landing';
import { slugify } from '../model/seo';
import styles from './SlugField.module.css';

export type SlugChange = { slug: string; slugLocked: boolean };

export type SlugFieldProps = {
  /** The title being typed: the auto slug and the `{tl} / 60 ký tự` count come from it. */
  title: string;
  slug: string;
  slugLocked: boolean;
  /** The slug the server has; a published post that changes it gets the redirect warning. */
  savedSlug: string;
  /** The post was published at least once: the slug stays locked (no `Tự tạo lại`). */
  publishedOnce: boolean;
  onChange: (change: SlugChange) => void;
  readOnly: boolean;
  error?: string | undefined;
};

function titleTone(tl: number): 'good' | 'warn' | 'none' {
  if (tl >= 30 && tl <= 60) return 'good';
  return tl ? 'warn' : 'none';
}

/**
 * Slug under the title (P4b-6): unlocked, it shows the auto slug dimmed and emits nothing; typing
 * locks it; `Tự tạo lại` unlocks a post that was never published.
 */
export function SlugField({
  title,
  slug,
  slugLocked,
  savedSlug,
  publishedOnce,
  onChange,
  readOnly,
  error,
}: SlugFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const auto = slugify(title);
  const host = landingHost();
  const tl = title.length;
  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <div className={styles.slug}>
          <label htmlFor={id} className="lb-sr-only">
            Đường dẫn
          </label>
          <span aria-hidden="true">{`${host}/bai-dang/`}</span>
          <input
            id={id}
            className={styles.input}
            value={slugLocked ? slug : auto}
            data-auto={slugLocked ? undefined : 'true'}
            placeholder="duong-dan"
            maxLength={200}
            disabled={readOnly}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              onChange({
                slug: e.target.value.toLowerCase().replace(/\s+/g, '-'),
                slugLocked: true,
              });
            }}
            onBlur={(e) => {
              // Raw while typing (a trailing `-` is the start of the next word); clean on leave.
              if (!slugLocked) return;
              const clean = slugify(e.target.value);
              if (clean !== e.target.value) onChange({ slug: clean, slugLocked: true });
            }}
          />
          {slugLocked && !publishedOnce ? (
            <button
              type="button"
              className={styles.regen}
              disabled={readOnly}
              onClick={() => {
                onChange({ slug: auto, slugLocked: false });
              }}
            >
              Tự tạo lại
            </button>
          ) : null}
        </div>
        <span className={styles.titleCount} data-tone={titleTone(tl)}>
          {`${String(tl)} / 60 ký tự`}
        </span>
      </div>
      {publishedOnce && slug !== savedSlug ? (
        <p className={styles.warning}>
          Đổi đường dẫn của bài đã xuất bản sẽ làm link cũ chuyển hướng.
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
