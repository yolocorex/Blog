/*
 * @Description: API 文档多维筛选、cURL 生成与在线调试路径解析单元测试
 */

import { describe, expect, it } from 'vitest';
import type { ApiEndpointDoc } from '@/api/services/apiDoc';
import {
  buildCurlSnippet,
  buildDefaultBodyJson,
  filterApiEndpoints,
  resolveDebugPath
} from '@/pages/admin/ApiDocs/utils';

const MOCK_DOCS: ApiEndpointDoc[] = [
  {
    id: '1',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'POST',
    path: '/admin/roles',
    summary: '新增自定义角色',
    description: '校验角色编码唯一性',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      {
        in: 'body',
        name: 'code',
        type: 'string',
        required: true,
        description: '编码',
        example: 'editor'
      },
      { in: 'body', name: 'level', type: 'number', required: true, description: '等级', example: 5 }
    ],
    responseExample: { id: '1' },
    errorCodes: ['40900']
  },
  {
    id: '2',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/articles/:id',
    summary: '文章详情',
    description: '读取单篇文章',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [{ in: 'path', name: 'id', type: 'string', required: true, description: '文章 ID' }],
    responseExample: { id: '1' },
    errorCodes: ['40400']
  }
];

describe('ApiDocs utils', () => {
  it('filters endpoints by combined dimensions', () => {
    const matched = filterApiEndpoints(MOCK_DOCS, {
      keyword: '角色',
      methods: ['POST'],
      module: 'role',
      authLevel: 'super_admin',
      onlyAudit: true,
      onlyRateLimited: false
    });
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe('1');
  });

  it('builds cURL snippet with Authorization and JSON payload for protected endpoints', () => {
    const roleDoc = MOCK_DOCS[0]!;
    const curl = buildCurlSnippet(roleDoc);
    expect(curl).toContain('curl -X POST "http://localhost:8090/api/v1/admin/roles"');
    expect(curl).toContain('Authorization: Bearer <ACCESS_TOKEN>');
    expect(curl).toContain('"code":"editor"');
  });

  it('builds default body JSON and safely encodes path params', () => {
    const roleDoc = MOCK_DOCS[0]!;
    const body = JSON.parse(buildDefaultBodyJson(roleDoc)) as { code: string; level: number };
    expect(body).toEqual({ code: 'editor', level: 5 });
    expect(resolveDebugPath('/articles/:id', { id: '123 456' })).toBe('/articles/123%20456');
  });
});
