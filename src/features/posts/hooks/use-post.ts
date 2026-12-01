import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { postRepo } from '../api/repo';
import { postKeys, type PostDto } from '../model/adapters';

/** One post for the editor; `null` (a new post, not created yet) does not fetch. */
export function usePost(id: string | null): UseQueryResult<PostDto> {
  return useQuery({
    queryKey: postKeys.detail(id ?? ''),
    queryFn: () => postRepo.get(id ?? ''),
    enabled: id !== null,
  });
}
