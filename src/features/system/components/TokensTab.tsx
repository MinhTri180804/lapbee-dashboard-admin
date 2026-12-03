import { Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { formatDate, formatDateTime } from '@/shared/lib/format-date';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Spinner,
  useToast,
  type DataTableColumn,
} from '@/shared/ui';
import { useCreateToken, useRevokeToken, useTokens } from '../hooks/use-tokens';
import { activeTokenCount, MAX_ACTIVE_TOKENS } from '../model/adapters';
import { TOKEN_LIMIT_MESSAGE } from '../model/copy';
import type { ApiToken } from '../model/adapters';
import { CreateTokenDialog } from './CreateTokenDialog';
import { NewTokenDialog } from './NewTokenDialog';
import styles from './TokensTab.module.css';

/** Active tokens first, revoked ones after; each group keeps the server's order. */
function sortTokens(list: readonly ApiToken[]): ApiToken[] {
  return [...list.filter((t) => t.revokedAt === null), ...list.filter((t) => t.revokedAt !== null)];
}

/** System · API tokens (§8.9). Assumes the user has `system.manage_tokens`; the page hides the tab otherwise. */
export function TokensTab() {
  const { data, isError } = useTokens();
  const create = useCreateToken();
  const revoke = useRevokeToken();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  /** The one-time token value: held here and nowhere else. */
  const [newToken, setNewToken] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiToken | null>(null);
  /** Set while a create request is in flight, so a second Enter cannot send another one. */
  const submitting = useRef(false);

  const rows = useMemo(() => (data ? sortTokens(data) : []), [data]);
  const atLimit = data !== undefined && activeTokenCount(data) >= MAX_ACTIVE_TOKENS;

  const submitCreate = async (name: string) => {
    if (submitting.current) return;
    submitting.current = true;
    let created;
    try {
      created = await create.mutateAsync(name);
    } finally {
      submitting.current = false;
    }
    setCreating(false);
    setNewToken(created.token);
    toast.show({ kind: 'success', title: 'Đã tạo token' });
  };

  const closeNewToken = () => {
    setNewToken(null);
    create.reset();
  };

  const confirmRevoke = () => {
    if (!revoking) return;
    revoke.mutate(revoking.id, {
      onSuccess: () => {
        toast.show({ kind: 'success', title: 'Đã thu hồi token' });
        setRevoking(null);
      },
      onError: () => {
        setRevoking(null);
      },
    });
  };

  const columns: DataTableColumn<ApiToken>[] = [
    { key: 'name', header: 'Tên', render: (t) => t.name },
    { key: 'createdAt', header: 'Tạo lúc', mono: true, render: (t) => formatDateTime(t.createdAt) },
    {
      key: 'lastUsedAt',
      header: 'Dùng lần cuối',
      mono: true,
      render: (t) => (t.lastUsedAt === null ? '—' : formatDateTime(t.lastUsedAt)),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (t) =>
        t.revokedAt === null ? (
          'Còn hiệu lực'
        ) : (
          <span className={styles.revoked}>{`Đã thu hồi ${formatDate(t.revokedAt)}`}</span>
        ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      render: (t) =>
        t.revokedAt === null ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Thu hồi ${t.name}`}
            onClick={() => {
              setRevoking(t);
            }}
          >
            Thu hồi
          </Button>
        ) : null,
    },
  ];

  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <p className={styles.desc}>
          Token để landing đọc nội dung đã xuất bản. Tối đa 2 token còn hiệu lực.
        </p>
        <Button
          variant="primary"
          icon={Plus}
          disabled={atLimit || data === undefined}
          title={atLimit ? TOKEN_LIMIT_MESSAGE : undefined}
          onClick={() => {
            setCreating(true);
          }}
        >
          Tạo token
        </Button>
      </div>

      {data ? (
        <DataTable columns={columns} rows={rows} rowKey={(t) => t.id} empty="Chưa có token nào." />
      ) : isError ? (
        <p role="alert">Không tải được danh sách token. Thử lại sau.</p>
      ) : (
        <Spinner />
      )}

      <CreateTokenDialog
        open={creating}
        onClose={() => {
          setCreating(false);
        }}
        onSubmit={submitCreate}
      />
      <NewTokenDialog token={newToken} onClose={closeNewToken} />
      <ConfirmDialog
        open={revoking !== null}
        title={`Thu hồi token ${revoking?.name ?? ''}?`}
        body="Landing dùng token này sẽ không đọc được nội dung nữa."
        confirmLabel="Thu hồi"
        tone="danger"
        busy={revoke.isPending}
        onConfirm={confirmRevoke}
        onCancel={() => {
          setRevoking(null);
        }}
      />
    </div>
  );
}
