/*
 * @Description: 零依赖纯函数：将 apiCatalog 转换为标准 OpenAPI 3.0.3 JSON 文档
 */

function toOpenApiPath(rawPath) {
  return rawPath.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
}

function buildOpenApiSpec(catalog) {
  const paths = {};

  for (const api of catalog) {
    const fullPath =
      api.baseType === 'root' ? toOpenApiPath(api.path) : `/api/v1${toOpenApiPath(api.path)}`;
    if (!paths[fullPath]) paths[fullPath] = {};

    const parameters = [];
    const bodyProps = {};
    const bodyRequired = [];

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

    const operation = {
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

    paths[fullPath][api.method.toLowerCase()] = operation;
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'yolo-blog API',
      version: '1.0.0',
      description:
        '企业级个人博客全栈 RESTful API 文档（64-bit 雪花 ID / 零 Storage 双 Token / 12 个正交 ErrorCode）'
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

module.exports = {
  buildOpenApiSpec,
  toOpenApiPath
};
