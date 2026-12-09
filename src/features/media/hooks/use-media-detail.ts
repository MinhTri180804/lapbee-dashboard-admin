import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';
import { mediaRepo, type MediaDetailDto, type MediaDto } from '../api/repo';
import { mediaKeys } from '../model/adapters';

/**
 * `paused` keeps the cached copy but never fetches: the panel sets it while deleting, so a
 * re-render after the delete removed the query does not fetch the deleted image again.
 */
export function useMediaDetail(
  id: string | null,
  { paused = false }: { paused?: boolean } = {},
): UseQueryResult<MediaDetailDto> {
  return useQuery({
    queryKey: mediaKeys.detail(id ?? ''),
    enabled: id !== null && !paused,
    queryFn: () => mediaRepo.get(id ?? ''),
  });
}

/**
 * Warms the images ‹ › would open next: their detail (within the query's stale time) and the
 * full-size file, so stepping shows the next image at once instead of loading it.
 */
export function usePrefetchMedia(media: readonly (MediaDto | undefined)[]): void {
  const queryClient = useQueryClient();
  const targets = media.filter((m): m is MediaDto => m !== undefined);
  const key = targets.map((m) => `${m.id}@${m.url}`).join('|');
  useEffect(() => {
    for (const m of targets) {
      // A failure here is not shown: opening that image fetches and reports it again.
      queryClient
        .query({ queryKey: mediaKeys.detail(m.id), queryFn: () => mediaRepo.get(m.id) })
        .catch(() => undefined);
      const img = new Image();
      img.src = m.url;
    }
    // `key` stands for `targets`, a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, queryClient]);
}
