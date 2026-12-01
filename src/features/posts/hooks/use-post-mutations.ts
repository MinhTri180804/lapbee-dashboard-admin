import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import { postRepo, type PostPatchBody } from '../api/repo';
import { postKeys, type PostBody, type PostDto } from '../model/adapters';

export type { PostPatchBody };

/**
 * P4b-12: every post change invalidates `['posts']` (lists, the sidebar total, details). The editor
 * shows errors itself (fields, blocks, `POST_INVALID`), so none of these toast; `VERSION_CONFLICT`
 * still opens the global conflict dialog.
 */
const meta = { invalidates: [postKeys.all], handlesErrors: true };

function invalidatePosts(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: postKeys.all });
}

/** Stores the post the server answered with, so the editor rebases on it without a refetch. */
function storePost(qc: QueryClient, dto: PostDto): void {
  qc.setQueryData(postKeys.detail(dto.id), dto);
  invalidatePosts(qc);
}

export function useCreatePost(): UseMutationResult<PostDto, Error, PostBody> {
  const qc = useQueryClient();
  return useMutation({
    meta,
    mutationFn: (body: PostBody) => postRepo.create(body),
    onSuccess: (dto) => {
      storePost(qc, dto);
    },
  });
}

export function useUpdatePost(): UseMutationResult<
  PostDto,
  Error,
  { id: string; body: PostPatchBody }
> {
  const qc = useQueryClient();
  return useMutation({
    meta,
    mutationFn: ({ id, body }: { id: string; body: PostPatchBody }) => postRepo.update(id, body),
    onSuccess: (dto) => {
      storePost(qc, dto);
    },
  });
}

export function usePublishPost(): UseMutationResult<
  PostDto,
  Error,
  { id: string; version: number }
> {
  const qc = useQueryClient();
  return useMutation({
    meta,
    mutationFn: ({ id, version }: { id: string; version: number }) => postRepo.publish(id, version),
    onSuccess: (dto) => {
      storePost(qc, dto);
    },
  });
}

export function useUnpublishPost(): UseMutationResult<
  PostDto,
  Error,
  { id: string; version: number }
> {
  const qc = useQueryClient();
  return useMutation({
    meta,
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      postRepo.unpublish(id, version),
    onSuccess: (dto) => {
      storePost(qc, dto);
    },
  });
}

export function useDeletePost(): UseMutationResult<void, Error, { id: string; version: number }> {
  const qc = useQueryClient();
  return useMutation({
    meta,
    mutationFn: ({ id, version }: { id: string; version: number }) => postRepo.remove(id, version),
    onSuccess: (_data, { id }) => {
      // Dropped first: refetching a deleted post would be a 404.
      qc.removeQueries({ queryKey: postKeys.detail(id) });
      invalidatePosts(qc);
    },
  });
}
