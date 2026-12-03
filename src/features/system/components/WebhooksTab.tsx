import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { formatDateTime } from '@/shared/lib/format-date';
import { lastPage, rangeLabel } from '@/shared/lib/pagination';
import { Badge, Button, DataTable, IconButton, Spinner, type DataTableColumn } from '@/shared/ui';
import { useDeliveryFailures } from '../hooks/use-delivery-failures';
import { FAILURES_PER_PAGE, type FailureItem } from '../model/adapters';
import styles from './WebhooksTab.module.css';

/** The page param is `wpage`, so it never collides with the audit tab's `page`. */
export const WEBHOOK_PAGE_PARAM = 'wpage';
const ERROR_MAX = 80;

function truncate(text: string): string {
  return text.length > ERROR_MAX ? `${text.slice(0, ERROR_MAX)}…` : text;
}

const columns: DataTableColumn<FailureItem>[] = [
  { key: 'createdAt', header: 'Tạo lúc', mono: true, render: (f) => formatDateTime(f.createdAt) },
  {
    key: 'tags',
    header: 'Tag',
    render: (f) => (
      <span className={styles.tags}>
        {f.tags.map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
      </span>
    ),
  },
  { key: 'attempts', header: 'Lần thử', mono: true, render: (f) => String(f.attempts) },
  {
    key: 'code',
    header: 'Mã',
    mono: true,
    render: (f) => (f.lastStatusCode === null ? '—' : String(f.lastStatusCode)),
  },
  {
    key: 'error',
    header: 'Lỗi',
    render: (f) =>
      f.lastError === null ? (
        '—'
      ) : (
        <span className={styles.error} title={f.lastError}>
          {truncate(f.lastError)}
        </span>
      ),
  },
  {
    key: 'finishedAt',
    header: 'Kết thúc lúc',
    mono: true,
    render: (f) => (f.finishedAt === null ? '—' : formatDateTime(f.finishedAt)),
  },
];

/** System · failed webhook deliveries (P5-8), read-only. Assumes `system.read`; the page hides the tab otherwise. */
export function WebhooksTab() {
  const [sp, setSp] = useSearchParams();
  const raw = Number(sp.get(WEBHOOK_PAGE_PARAM) ?? '1');
  const page = Number.isInteger(raw) && raw >= 1 ? Math.min(raw, 100000) : 1;
  const list = useDeliveryFailures(page);
  const data = list.data;

  const goPage = (next: number) => {
    setSp((prev) => {
      const params = new URLSearchParams(prev);
      if (next > 1) params.set(WEBHOOK_PAGE_PARAM, String(next));
      else params.delete(WEBHOOK_PAGE_PARAM);
      return params;
    });
  };

  const pages = data ? lastPage(data.total, FAILURES_PER_PAGE) : 1;
  const pastEnd = data !== undefined && data.total > 0 && page > pages;

  return (
    <div className={styles.root}>
      <p className={styles.desc}>
        Các lần báo landing làm mới nội dung bị lỗi sau khi đã thử lại hết lượt.
      </p>
      {data === undefined ? (
        list.isError ? (
          <p role="alert" className={styles.alert}>
            Không tải được danh sách lần gửi lỗi. Thử lại sau.
          </p>
        ) : (
          <Spinner />
        )
      ) : pastEnd ? (
        <div className={styles.pastEnd}>
          <p>Không có lần gửi nào ở trang này.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              goPage(1);
            }}
          >
            Về trang 1
          </Button>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data.items}
            rowKey={(f) => f.id}
            empty="Không có lần gửi nào bị lỗi."
          />
          <div className={styles.footer}>
            <span className="lb-label">
              {rangeLabel(page, data.total, FAILURES_PER_PAGE, 'mục')}
            </span>
            <div className={styles.pager}>
              <IconButton
                icon={ChevronLeft}
                label="Trang trước"
                disabled={page <= 1}
                onClick={() => {
                  goPage(page - 1);
                }}
              />
              <IconButton
                icon={ChevronRight}
                label="Trang sau"
                disabled={page >= pages}
                onClick={() => {
                  goPage(page + 1);
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
