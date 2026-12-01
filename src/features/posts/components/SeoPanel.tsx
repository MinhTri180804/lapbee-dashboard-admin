import { CircleAlert, CircleCheck, CircleX, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { Badge, Card, TextField } from '@/shared/ui';
import { scoreBand, type SeoCheck, type SeoResult, type SeoStatus } from '../model/seo';
import styles from './SeoPanel.module.css';

export type SeoPanelProps = {
  /** `analyze` of the form (the page computes it once for this panel and the word count). */
  result: SeoResult;
  kw: string;
  onKwChange: (kw: string) => void;
  readOnly: boolean;
  error?: string | undefined;
};

const ORDER: Record<SeoStatus, number> = { bad: 0, warn: 1, good: 2 };
const ICON: Record<SeoStatus, LucideIcon> = { good: CircleCheck, warn: CircleAlert, bad: CircleX };
const GROUPS: { group: SeoCheck['group']; label: string }[] = [
  { group: 'seo', label: 'Tối ưu tìm kiếm' },
  { group: 'read', label: 'Dễ đọc' },
];

function CheckGroup({ label, checks }: { label: string; checks: SeoCheck[] }) {
  const id = useId();
  const sorted = [...checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <div className={styles.group}>
      <span id={id} className="lb-label">
        {label}
      </span>
      <ul className={styles.checks} aria-labelledby={id}>
        {sorted.map((c) => {
          const Icon = ICON[c.status];
          return (
            <li key={c.label} className={styles.check} data-status={c.status}>
              <Icon size={17} aria-hidden="true" className={styles.icon} />
              <div className={styles.text}>
                <span className={styles.checkLabel}>{c.label}</span>
                <span className={styles.detail}>{c.detail}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "Đánh giá SEO": score, band, ticks and the checks grouped by kind (design lines 553–590). */
export function SeoPanel({ result, kw, onKwChange, readOnly, error }: SeoPanelProps) {
  const titleId = useId();
  const band = scoreBand(result.score);
  const count = (s: SeoStatus) => result.checks.filter((c) => c.status === s).length;
  const bad = count('bad');
  return (
    <section aria-labelledby={titleId}>
      <Card padding={0}>
        <div className={styles.top}>
          <div className={styles.head}>
            <h3 id={titleId} className={styles.title}>
              Đánh giá SEO
            </h3>
            <Badge tone={band.tone}>{band.label}</Badge>
          </div>
          <TextField
            label="Từ khoá chính"
            placeholder="vd. pin laptop"
            value={kw}
            maxLength={100}
            disabled={readOnly}
            {...(error ? { error } : {})}
            onChange={(e) => {
              onKwChange(e.target.value);
            }}
          />
          <div className={styles.scoreRow}>
            <div className={styles.score}>
              <span className={styles.scoreValue}>{result.score}</span>
              <span className={styles.scoreMax}>/100</span>
            </div>
            <div className={styles.counts}>
              <span>{bad ? `${String(bad)} lỗi cần sửa` : 'Không có lỗi'}</span>
              <span>{`${String(count('warn'))} gợi ý · ${String(count('good'))} đạt`}</span>
            </div>
          </div>
          <div className={styles.ticks} aria-hidden="true">
            {result.checks.map((c) => (
              <span
                key={c.label}
                data-testid="seo-tick"
                title={c.label}
                className={styles.tick}
                data-status={c.status}
              />
            ))}
          </div>
        </div>
        <div className={styles.groups}>
          {GROUPS.map(({ group, label }) => (
            <CheckGroup
              key={group}
              label={label}
              checks={result.checks.filter((c) => c.group === group)}
            />
          ))}
        </div>
      </Card>
    </section>
  );
}

/** "{wc} từ · {read} phút đọc", for the bar above the editor. */
export function WordCount({ result }: { result: Pick<SeoResult, 'wc' | 'read'> }) {
  return (
    <span className="lb-label">{`${String(result.wc)} từ · ${String(result.read)} phút đọc`}</span>
  );
}
