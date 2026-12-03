import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { systemRepo, type ApiToken, type NewToken } from '../api/repo';
import { systemKeys } from '../model/adapters';

export function useTokens(enabled = true): UseQueryResult<ApiToken[]> {
  return useQuery({
    queryKey: systemKeys.tokens,
    queryFn: () => systemRepo.tokens.list(),
    enabled,
  });
}

/**
 * The dialog shows the API_TOKEN_LIMIT error itself. The returned token is handed to the caller
 * via `mutateAsync` only: it must never be written to a query cache.
 */
export function useCreateToken(): UseMutationResult<NewToken, Error, string> {
  const qc = useQueryClient();
  return useMutation({
    meta: { invalidates: [systemKeys.tokens], handlesErrors: true },
    // Drop the mutation (and its `data`, the token) as soon as it has no observers.
    gcTime: 0,
    mutationFn: (name: string) => systemRepo.tokens.create(name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: systemKeys.tokens });
    },
  });
}

/**
 * Reloads the list on any outcome: a 404 means the token was already revoked elsewhere, and the
 * row on screen is stale.
 */
export function useRevokeToken(): UseMutationResult<void, Error, string> {
  const qc = useQueryClient();
  return useMutation({
    meta: { invalidates: [systemKeys.tokens] },
    mutationFn: (id: string) => systemRepo.tokens.revoke(id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: systemKeys.tokens });
    },
  });
}
