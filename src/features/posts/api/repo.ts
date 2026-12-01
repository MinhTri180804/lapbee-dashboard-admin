import { http } from '@/shared/api/client';
import type { Body, Query, Res } from '@/shared/api/types';

export type PostList = Res<'/admin/v1/posts', 'get', 200>;
export type PostListItem = PostList['items'][number];
export type PostQuery = Query<'/admin/v1/posts', 'get'>;

/** `GET /posts/:id`; create, update, publish and unpublish answer with the same post. */
export type PostDto = Res<'/admin/v1/posts/{id}', 'get', 200>;
export type PostBody = Body<'/admin/v1/posts', 'post'>;
export type PostPatchBody = Body<'/admin/v1/posts/{id}', 'patch'>;

export const postRepo = {
  async list(query: PostQuery): Promise<PostList> {
    return (await http.get<PostList>('/posts', { params: query })).data;
  },
  async get(id: string): Promise<PostDto> {
    return (await http.get<PostDto>(`/posts/${id}`)).data;
  },
  async create(body: PostBody): Promise<PostDto> {
    return (await http.post<PostDto>('/posts', body)).data;
  },
  async update(id: string, body: PostPatchBody): Promise<PostDto> {
    return (await http.patch<PostDto>(`/posts/${id}`, body)).data;
  },
  async remove(id: string, version: number): Promise<void> {
    await http.delete(`/posts/${id}`, { params: { version } });
  },
  async publish(id: string, version: number): Promise<PostDto> {
    return (await http.post<PostDto>(`/posts/${id}/publish`, { version })).data;
  },
  async unpublish(id: string, version: number): Promise<PostDto> {
    return (await http.post<PostDto>(`/posts/${id}/unpublish`, { version })).data;
  },
};
