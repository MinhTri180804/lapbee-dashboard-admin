import { http } from '@/shared/api/client';
import type { Query, Res } from '@/shared/api/types';

export type ApiToken = Res<'/admin/v1/api-tokens', 'get', 200>[number];
export type NewToken = Res<'/admin/v1/api-tokens', 'post', 201>;
export type AuditPage = Res<'/admin/v1/audit-logs', 'get', 200>;
export type AuditItem = AuditPage['items'][number];
export type AuditQuery = Query<'/admin/v1/audit-logs', 'get'>;
export type FailurePage = Res<'/admin/v1/delivery/failures', 'get', 200>;
export type FailureItem = FailurePage['items'][number];

export const systemRepo = {
  tokens: {
    async list(): Promise<ApiToken[]> {
      return (await http.get<ApiToken[]>('/api-tokens')).data;
    },
    async create(name: string): Promise<NewToken> {
      return (await http.post<NewToken>('/api-tokens', { name })).data;
    },
    async revoke(id: string): Promise<void> {
      await http.delete(`/api-tokens/${id}`);
    },
  },
  audit: {
    async list(q: AuditQuery): Promise<AuditPage> {
      return (await http.get<AuditPage>('/audit-logs', { params: q })).data;
    },
  },
  deliveries: {
    async failures(q: { page: number; perPage: number }): Promise<FailurePage> {
      return (await http.get<FailurePage>('/delivery/failures', { params: q })).data;
    },
  },
};
