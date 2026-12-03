import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { systemRepo, type AuditPage } from '../api/repo';
import { systemKeys, toAuditQuery, type AuditFilters } from '../model/adapters';

export function useAuditLogs(filters: AuditFilters, enabled = true): UseQueryResult<AuditPage> {
  const query = toAuditQuery(filters);
  return useQuery({
    queryKey: systemKeys.audit(query),
    queryFn: () => systemRepo.audit.list(query),
    enabled,
    placeholderData: keepPreviousData,
  });
}
