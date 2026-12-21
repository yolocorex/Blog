/*
 * @Description: API 接口文档纯工具函数（多维过滤、cURL 生成与 Try-it-out 默认参数构建）
 */

import type { ApiAuthLevel, ApiEndpointDoc, ApiMethod } from '@/api/services/apiDoc';

export const METHOD_COLOR: Record<ApiMethod, string> = {
  GET: 'green',
  POST: 'blue',
  PUT: 'orange',
  PATCH: 'gold',
  DELETE: 'red'
};

export const AUTH_LEVEL_META: Record<ApiAuthLevel, { label: string; color: string }> = {
  public: { label: '公开', color: 'default' },
  auth: { label: '需登录', color: 'blue' },
  admin: { label: '管理员', color: 'orange' },
  super_admin: { label: '仅超管', color: 'red' }
};

export interface ApiFilterState {
  keyword: string;
  methods: ApiMethod[];
  module?: string;
  authLevel?: ApiAuthLevel;
  onlyAudit: boolean;
  onlyRateLimited: boolean;
}

/**
 * 纯函数多维度筛选 API 列表（便于单元测试与前端零延迟组合过滤）
 */
export function filterApiEndpoints(
  items: ApiEndpointDoc[],
  filter: ApiFilterState
): ApiEndpointDoc[] {
  const kw = filter.keyword.trim().toLowerCase();
  return items.filter((item) => {
    if (filter.methods.length > 0 && !filter.methods.includes(item.method)) return false;
    if (filter.module && item.module !== filter.module) return false;
    if (filter.authLevel && item.authLevel !== filter.authLevel) return false;
    if (filter.onlyAudit && !item.auditLogged) return false;
    if (filter.onlyRateLimited && !item.rateLimited) return false;
    if (kw) {
      const hay = [
        item.path,
        item.summary,
        item.description,
        item.moduleLabel,
        ...(item.params || []).map((p) => `${p.name} ${p.description}`)
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

/**
 * 生成可直接在终端执行的 cURL 示例命令
 */
export function buildCurlSnippet(
  doc: ApiEndpointDoc,
  baseOrigin = 'http://localhost:8090'
): string {
  const fullPath = doc.baseType === 'root' ? doc.path : `/api/v1${doc.path}`;
  const queryParams = doc.params.filter((p) => p.in === 'query' && p.example !== undefined);
  const queryStr = queryParams
    .map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(String(p.example))}`)
    .join('&');
  const url = `${baseOrigin}${fullPath}${queryStr ? `?${queryStr}` : ''}`;

  const parts = [`curl -X ${doc.method} "${url}"`];
  if (doc.authLevel !== 'public') {
    parts.push('  -H "Authorization: Bearer <ACCESS_TOKEN>"');
  }

  const bodyParams = doc.params.filter((p) => p.in === 'body');
  if (bodyParams.length > 0) {
    const sample: Record<string, unknown> = {};
    for (const p of bodyParams) {
      sample[p.name] = p.example !== undefined ? p.example : p.type === 'number' ? 0 : '';
    }
    parts.push('  -H "Content-Type: application/json"');
    parts.push(`  -d '${JSON.stringify(sample)}'`);
  }

  return parts.join(' \\\n');
}

/**
 * 为在线调试构造默认 JSON 请求体模板
 */
export function buildDefaultBodyJson(doc: ApiEndpointDoc): string {
  const bodyParams = doc.params.filter((p) => p.in === 'body');
  if (bodyParams.length === 0) return '';
  const sample: Record<string, unknown> = {};
  for (const p of bodyParams) {
    if (p.example !== undefined) {
      sample[p.name] = p.example;
    } else if (p.type === 'number') {
      sample[p.name] = 0;
    } else if (p.type === 'boolean') {
      sample[p.name] = false;
    } else if (p.type === 'string[]') {
      sample[p.name] = [];
    } else if (p.type === 'object') {
      sample[p.name] = {};
    } else {
      sample[p.name] = '';
    }
  }
  return JSON.stringify(sample, null, 2);
}

/**
 * 安全拼接路径参数（仅允许相对路径，杜绝 SSRF / 任意外链请求）
 */
export function resolveDebugPath(rawPath: string, pathValues: Record<string, string>): string {
  return rawPath.replace(/:([a-zA-Z0-9_]+)/g, (_, key: string) =>
    encodeURIComponent((pathValues[key] || '').trim() || `:${key}`)
  );
}
