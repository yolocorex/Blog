/**
 * @fileoverview 站内结构化 API 接口目录类型契约（支撑超管在线 API 文档与 OpenAPI 3.0.3 导出）
 */
export type ApiCatalogHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type ApiCatalogParamIn = 'path' | 'query' | 'body' | 'header';
export type ApiCatalogAuthLevel = 'public' | 'auth' | 'admin' | 'super_admin';

export interface ApiCatalogParamSpec {
  readonly in: ApiCatalogParamIn;
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly description: string;
  readonly example?: unknown;
}

export interface ApiCatalogEntry {
  readonly id: string;
  readonly module: string;
  readonly moduleLabel: string;
  readonly method: ApiCatalogHttpMethod;
  readonly path: string;
  readonly baseType?: 'root' | 'v1';
  readonly summary: string;
  readonly description: string;
  readonly authLevel: ApiCatalogAuthLevel;
  readonly rateLimited: boolean;
  readonly auditLogged: boolean;
  readonly params: readonly ApiCatalogParamSpec[];
  readonly responseExample: unknown;
  readonly errorCodes: readonly string[];
}
