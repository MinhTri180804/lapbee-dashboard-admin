import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { systemRepo, type FailurePage } from '../api/repo';
import { FAILURES_PER_PAGE, systemKeys } from '../model/adapters';

export function useDeliveryFailures(page: number, enabled = true): UseQueryResult<FailurePage> {
  return useQuery({
    queryKey: systemKeys.failures(page),
    queryFn: () => systemRepo.deliveries.failures({ page, perPage: FAILURES_PER_PAGE }),
    enabled,
    placeholderData: keepPreviousData,
  });
}
