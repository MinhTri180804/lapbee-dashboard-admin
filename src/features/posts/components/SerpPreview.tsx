import { useId } from 'react';
import { formatDate } from '@/shared/lib/format-date';
import { Card, TextArea } from '@/shared/ui';
import { cx } from '@/shared/ui/cx';
import logoMark from '@/shared/ui/brand/logo-mark.png';
import { landingHost } from '../model/landing';
import styles from './SerpPreview.module.css';

export type SerpPreviewProps = {
  title: string;
  slug: string;
  meta: string;
  excerpt: string;
  /** `YYYY-MM-DD`, or `''` (the preview then shows today). */
  date: string;
  onMetaChange: (meta: string) => void;
  onExcerptChange: (excerpt: string) => void;
  readOnly: boolean;
  errors?: { meta?: string | undefined; excerpt?: string | undefined };
};

const META_TARGET = 160;
const TITLE_CUT = 58;
const META_CUT = 155;

function cut(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function metaTone(ml: number): 'good' | 'warn' | 'bad' {
  if (ml >= 120 && ml <= META_TARGET) return 'good';
  return ml > META_TARGET ? 'bad' : 'warn';
}

/** "Hiển thị trên Google": meta description, excerpt (P4b-5) and the search result preview. */
export function SerpPreview({
  title,
  slug,
  meta,
  excerpt,
  date,
  onMetaChange,
  onExcerptChange,
  readOnly,
  errors,
}: SerpPreviewProps) {
  const titleId = useId();
  const ml = meta.length;
  const shownDate = formatDate(date || new Date().toISOString());
  return (
    <section aria-labelledby={titleId}>
      <Card padding={16} className={cx(styles.card)}>
        <h3 id={titleId} className={styles.title}>
          Hiển thị trên Google
        </h3>
        <div className={styles.meta}>
          <TextArea
            label="Mô tả meta"
            rows={3}
            placeholder="Tóm tắt bài viết trong 1–2 câu, có chứa từ khoá."
            value={meta}
            maxLength={300}
            disabled={readOnly}
            {...(errors?.meta ? { error: errors.meta } : {})}
            onChange={(e) => {
              onMetaChange(e.target.value);
            }}
          />
          <div className={styles.length}>
            <span className={styles.bar} aria-hidden="true">
              <span
                className={styles.fill}
                data-tone={metaTone(ml)}
                style={{ width: `${String(Math.min(100, (ml / META_TARGET) * 100))}%` }}
              />
            </span>
            <span className={styles.count}>{`${String(ml)} / ${String(META_TARGET)}`}</span>
          </div>
        </div>
        <TextArea
          label="Tóm tắt"
          placeholder="Tóm tắt nội dung bài viết, hiện trên thẻ bài đăng."
          rows={3}
          hint="Để trống thì lấy đoạn đầu bài viết."
          value={excerpt}
          maxLength={300}
          disabled={readOnly}
          {...(errors?.excerpt ? { error: errors.excerpt } : {})}
          onChange={(e) => {
            onExcerptChange(e.target.value);
          }}
        />
        <div className={styles.serp}>
          <div className={styles.site}>
            <span className={styles.logo}>
              <img src={logoMark} alt="" height={14} />
            </span>
            <div className={styles.siteText}>
              <span className={styles.siteName}>LAPBEE</span>
              <span className={styles.url}>{`${landingHost()} › bai-dang › ${slug || '…'}`}</span>
            </div>
          </div>
          <span className={styles.serpTitle}>
            {`${cut(title || 'Tiêu đề bài viết', TITLE_CUT)} · LAPBEE`}
          </span>
          <span className={styles.desc}>
            {meta ? (
              <>
                <span className={styles.date}>{shownDate}</span>
                {` — ${cut(meta, META_CUT)}`}
              </>
            ) : (
              'Chưa có mô tả meta. Google sẽ tự lấy một đoạn trong bài viết, thường không phải đoạn bạn muốn.'
            )}
          </span>
        </div>
      </Card>
    </section>
  );
}
