/**
 * @fileoverview 零依赖 OpenAPI 3.0.3 规范构造器与 API 目录多维过滤纯函数
 */
import type { ApiCatalogEntry } from './catalog/api-catalog.types';

export interface FilterApiCatalogQuery {
  readonly keyword?: string;
  readonly method?: string;
  readonly module?: string;
  readonly authLevel?: string;
  readonly auditLogged?: string | boolean;
  readonly rateLimited?: string | boolean;
}

/**
 * 纯函数：将 `:id` 风格路由路径转换为标准 OpenAPI `{id}` 模板路径
 */
export function toOpenApiPath(rawPath: string): string {
  return rawPath.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
}

/**
 * 纯函数：多维组合过滤 API 目录（支持关键词、HTTP 方法、模块、鉴权级别、审计与限流筛选）
 */
export function filterApiCatalog(
  catalog: readonly ApiCatalogEntry[],
  query: FilterApiCatalogQuery = {}
): ApiCatalogEntry[] {
  const keyword = String(query.keyword || '')
    .trim()
    .toLowerCase();
  const method = String(query.method || '')
    .trim()
    .toUpperCase();
  const moduleName = String(query.module || '')
    .trim()
    .toLowerCase();
  const authLevel = String(query.authLevel || '').trim();
  const onlyAudit =
    query.auditLogged === true || query.auditLogged === 'true' || query.auditLogged === '1';
  const onlyRateLimited =
    query.rateLimited === true || query.rateLimited === 'true' || query.rateLimited === '1';

  return catalog.filter((item) => {
    if (method && !method.split(',').includes(item.method)) return false;
    if (moduleName && item.module.toLowerCase() !== moduleName) return false;
    if (authLevel && item.authLevel !== authLevel) return false;
    if (onlyAudit && !item.auditLogged) return false;
    if (onlyRateLimited && !item.rateLimited) return false;

    if (keyword) {
      const haystack = [
        item.path,
        item.summary,
        item.description,
        item.moduleLabel,
        ...(item.params || []).map((p) => `${p.name} ${p.description}`)
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    return true;
  });
}

/**
 * 纯函数：将结构化 `apiCatalog` 转换为兼容 Swagger / Apifox / Postman 导入的 OpenAPI 3.0.3 规范对象
 */
export function buildOpenApiSpec(catalog: readonly ApiCatalogEntry[]) {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const api of catalog) {
    const fullPath =
      api.baseType === 'root' ? toOpenApiPath(api.path) : `/api/v1${toOpenApiPath(api.path)}`;
    if (!paths[fullPath]) paths[fullPath] = {};

    const parameters: Array<Record<string, unknown>> = [];
    const bodyProps: Record<string, unknown> = {};
    const bodyRequired: string[] = [];

    for (const p of api.params || []) {
      if (p.in === 'body') {
        bodyProps[p.name] = {
          type: p.type === 'string[]' ? 'array' : p.type === 'number' ? 'number' : p.type,
          description: p.description || '',
          ...(p.example !== undefined ? { example: p.example } : {}),
          ...(p.type === 'string[]' ? { items: { type: 'string' } } : {})
        };
        if (p.required) bodyRequired.push(p.name);
      } else {
        parameters.push({
          in: p.in,
          name: p.name,
          required: Boolean(p.required),
          description: p.description || '',
          schema: {
            type: p.type === 'number' ? 'number' : 'string',
            ...(p.example !== undefined ? { example: p.example } : {})
          }
        });
      }
    }

    const operation: Record<string, unknown> = {
      operationId: api.id,
      tags: [api.moduleLabel || api.module],
      summary: api.summary,
      description: api.description,
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(Object.keys(bodyProps).length > 0
        ? {
            requestBody: {
              required: bodyRequired.length > 0,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: bodyProps,
                    ...(bodyRequired.length > 0 ? { required: bodyRequired } : {})
                  }
                }
              }
            }
          }
        : {}),
      ...(api.authLevel !== 'public' ? { security: [{ bearerAuth: [] }] } : {}),
      responses: {
        200: {
          description: '成功响应',
          content: {
            'application/json': {
              example: {
                code: '200',
                data: api.responseExample ?? null,
                message: '操作成功',
                requestId: 'req-example-id',
                timestamp: 1766160000000
              }
            }
          }
        }
      }
    };

    paths[fullPath]![api.method.toLowerCase()] = operation;
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'yolo-blog API',
      version: '2.0.0',
      description:
        '企业级个人博客全栈 RESTful API 文档（NestJS + TypeScript 5.8 + PostgreSQL 16 / 64-bit 雪花 ID / 零 Storage 双 Token / 12 个正交 ErrorCode）'
    },
    servers: [{ url: 'http://localhost:8090', description: '本地开发服务' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    },
    paths
  };
}
