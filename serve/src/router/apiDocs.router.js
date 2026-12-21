/*
 * @Description: 站内 API 接口文档与 OpenAPI 导出路由（严格限定仅 super_admin 可见）
 */
const Router = require('koa-router');

const { auth, requireRole } = require('../middleware/auth.middleware');
const apiCatalog = require('../docs/apiCatalog');
const { buildOpenApiSpec } = require('../docs/openapiBuilder');

const router = new Router({ prefix: '/api/v1/admin/api-docs' });

/**
 * 过滤 API 目录纯函数（支持关键词、方法、模块、权限等级、审计与限流多维组合筛选）
 */
function filterApiCatalog(catalog, query = {}) {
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
  const onlyAudit = query.auditLogged === 'true' || query.auditLogged === '1';
  const onlyRateLimited = query.rateLimited === 'true' || query.rateLimited === '1';

  return catalog.filter((item) => {
    if (method && !method.split(',').includes(item.method)) return false;
    if (moduleName && item.module.toLowerCase() !== moduleName) return false;
    if (authLevel && item.authLevel !== authLevel) return false;
    if (onlyAudit && !item.auditLogged) return false;
    if (onlyRateLimited && !item.rateLimited) return false;
    if (keyword) {
      const hay = [
        item.path,
        item.summary,
        item.description,
        item.moduleLabel,
        ...(item.params || []).map((p) => `${p.name} ${p.description}`)
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });
}

router.get('/', auth, requireRole('super_admin'), (ctx) => {
  const items = filterApiCatalog(apiCatalog, ctx.query);
  const moduleMap = new Map();
  for (const item of apiCatalog) {
    if (!moduleMap.has(item.module)) {
      moduleMap.set(item.module, { code: item.module, label: item.moduleLabel, count: 0 });
    }
    moduleMap.get(item.module).count += 1;
  }

  ctx.ok(
    {
      total: apiCatalog.length,
      filteredTotal: items.length,
      modules: [...moduleMap.values()],
      items
    },
    '获取 API 文档成功'
  );
});

router.get('/openapi', auth, requireRole('super_admin'), (ctx) => {
  const spec = buildOpenApiSpec(apiCatalog);
  ctx.set('Content-Type', 'application/json; charset=utf-8');
  ctx.set('Content-Disposition', 'attachment; filename="yolo-blog-openapi.json"');
  ctx.body = JSON.stringify(spec, null, 2);
});

module.exports = router;
module.exports.filterApiCatalog = filterApiCatalog;
