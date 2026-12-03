import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useCan } from '@/shared/auth/permissions';
import { PageHeader, Tabs, tabPanelProps } from '@/shared/ui';
import { AuditTab } from '../components/AuditTab';
import { TokensTab } from '../components/TokensTab';
import { WebhooksTab } from '../components/WebhooksTab';
import styles from './SystemPage.module.css';

const ID_PREFIX = 'system';

type TabValue = 'tokens' | 'audit' | 'webhooks';

/**
 * System (P5-2): tabs follow the user's permissions, in this order. The tab is in the URL
 * (`?tab=`); each tab keeps its own params next to it (audit filters, `wpage`), and switching
 * tabs pushes an entry with only `tab`.
 */
export function SystemPage() {
  const canTokens = useCan('system.manage_tokens');
  const canAudit = useCan('audit.read');
  const canWebhooks = useCan('system.read');
  const [sp, setSp] = useSearchParams();

  const items: { value: TabValue; label: string }[] = [
    ...(canTokens ? [{ value: 'tokens' as const, label: 'Token API' }] : []),
    ...(canAudit ? [{ value: 'audit' as const, label: 'Nhật ký thao tác' }] : []),
    ...(canWebhooks ? [{ value: 'webhooks' as const, label: 'Webhook lỗi' }] : []),
  ];
  const requested = sp.get('tab');
  const requestedItem = items.find((i) => i.value === requested);
  const active = requestedItem?.value ?? items[0]?.value;

  useEffect(() => {
    if (!requestedItem && active) setSp({ tab: active }, { replace: true });
  }, [requestedItem, active, setSp]);

  return (
    <div className={styles.page}>
      <PageHeader eyebrow="Quản trị · Hệ thống" title="Hệ thống" />
      <div className={styles.body}>
        <Tabs
          items={items}
          value={active ?? ''}
          onChange={(value) => {
            setSp({ tab: value });
          }}
          label="Mục hệ thống"
          idPrefix={ID_PREFIX}
        />
        {active ? (
          <div {...tabPanelProps(ID_PREFIX, active)}>
            {active === 'tokens' ? (
              <TokensTab />
            ) : active === 'audit' ? (
              <AuditTab />
            ) : (
              <WebhooksTab />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
