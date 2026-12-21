/*
 * @Description: 站内 API 接口文档服务与类型定义
 */

import { http, httpInstance } from '@/api/http';

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type ApiAuthLevel = 'public' | 'auth' | 'admin' | 'super_admin';

export interface ApiParamMeta {
  in: 'path' | 'query' | 'body' | 'header' | 'file';
  name: string;
  type: string;
  required: boolean;
  description: string;
  example?: string | number | boolean | string[];
}

export interface ApiEndpointDoc {
  id: string;
  module: string;
  moduleLabel: string;
  method: ApiMethod;
  path: string;
  baseType?: 'root' | 'api';
  summary: string;
  description: string;
  authLevel: ApiAuthLevel;
  rateLimited: boolean;
  auditLogged: boolean;
  deprecated?: boolean;
  params: ApiParamMeta[];
  responseExample: unknown;
  errorCodes: string[];
}

export interface ApiModuleMeta {
  code: string;
  label: string;
  count: number;
}

export interface ApiDocsResponse {
  total: number;
  filteredTotal: number;
  modules: ApiModuleMeta[];
  items: ApiEndpointDoc[];
}

export const getApiDocs = (params?: {
  keyword?: string;
  method?: string;
  module?: string;
  authLevel?: string;
  auditLogged?: string;
  rateLimited?: string;
}) => http.get<ApiDocsResponse>({ url: '/admin/api-docs', params });

export const downloadOpenApiSpec = async (): Promise<Blob> => {
  const res = await httpInstance.get<Blob>('/admin/api-docs/openapi', { responseType: 'blob' });
  return res.data;
};
