/*
 * @Description: RBAC 校验、字典校验与 API 文档/OpenAPI 生成器单元测试
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { createRoleSchema, replaceRoleRoutesSchema } = require('../src/validators/role.validator');
const { createDictTypeSchema, createDictItemSchema } = require('../src/validators/dict.validator');
const { createRouteSchema, toggleRouteStatusSchema } = require('../src/validators/route.validator');
const routeService = require('../src/service/route.service');
const apiCatalog = require('../src/docs/apiCatalog');
const { buildOpenApiSpec, toOpenApiPath } = require('../src/docs/openapiBuilder');
const { filterApiCatalog } = require('../src/router/apiDocs.router');

describe('RBAC / Route / Dict validators', () => {
  it('validates role code format and routeIds array', () => {
    const okRole = createRoleSchema.validate({
      code: 'column_editor',
      name: '专栏编辑',
      level: 5,
      dataScope: 'SELF'
    });
    assert.equal(okRole.error, undefined);

    const badRole = createRoleSchema.validate({
      code: 'Bad-Code!',
      name: '非法',
      level: 5
    });
    assert.ok(badRole.error);

    const okAssign = replaceRoleRoutesSchema.validate({ routeIds: ['11', '13', '16'] });
    assert.equal(okAssign.error, undefined);

    const badAssign = replaceRoleRoutesSchema.validate({ routeIds: ['not-an-id'] });
    assert.ok(badAssign.error);
  });

  it('validates dict type & item schemas', () => {
    const okType = createDictTypeSchema.validate({ code: 'article_level', name: '文章分级' });
    assert.equal(okType.error, undefined);

    const okItem = createDictItemSchema.validate({
      dictTypeId: '1',
      label: '精选',
      value: 'featured',
      color: 'gold'
    });
    assert.equal(okItem.error, undefined);

    const badItem = createDictItemSchema.validate({
      dictTypeId: 'abc',
      label: '坏项',
      value: 'x'
    });
    assert.ok(badItem.error);
  });

  it('validates route creation and status toggle schemas', () => {
    const okRoute = createRouteSchema.validate({
      path: 'reports',
      name: 'reports',
      component: 'Dashboard',
      permissionCode: 'admin:reports',
      meta: { title: '报表中心', icon: 'DashboardOutlined', type: 'admin' }
    });
    assert.equal(okRoute.error, undefined);

    const okDir = createRouteSchema.validate({
      path: 'system-group',
      name: 'systemGroup',
      nodeType: 'directory',
      meta: { title: '系统分组', icon: 'SettingOutlined', type: 'admin' }
    });
    assert.equal(okDir.error, undefined);
    assert.equal(okDir.value.component, 'Directory');

    const okToggle = toggleRouteStatusSchema.validate({ isEnabled: false });
    assert.equal(okToggle.error, undefined);
  });

  it('enforces max 3-level menu tree depth and prevents parent cycles', () => {
    const nodes = [
      { id: '1', parentId: null },
      { id: '2', parentId: '1' },
      { id: '3', parentId: '2' },
      { id: '10', parentId: null },
      { id: '11', parentId: '10' }
    ];

    // 允许在第 2 级节点下新建第 3 级叶子节点
    assert.doesNotThrow(() =>
      routeService.validateRouteHierarchy({ allNodes: nodes, targetParentId: '2' })
    );

    // 禁止在第 3 级节点下继续挂第 4 级节点（42200）
    assert.throws(
      () => routeService.validateRouteHierarchy({ allNodes: nodes, targetParentId: '3' }),
      (err) => err.code === '42200'
    );

    // 禁止将高度为 2 的子树（10 -> 11）挂到第 2 级节点（2）下，因为总深 2 + 2 = 4 > 3
    assert.throws(
      () =>
        routeService.validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '2',
          movingNodeId: '10'
        }),
      (err) => err.code === '42200'
    );

    // 禁止父级指向自身或子孙形成环路（40900）
    assert.throws(
      () =>
        routeService.validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '1',
          movingNodeId: '1'
        }),
      (err) => err.code === '40900'
    );
    assert.throws(
      () =>
        routeService.validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '3',
          movingNodeId: '1'
        }),
      (err) => err.code === '40900'
    );
  });

  it('preserves ancestor directory chain when filtering tree routes by keyword', () => {
    const flat = [
      {
        id: '100',
        path: 'system',
        name: 'system',
        parentId: null,
        isEnabled: true,
        meta: { title: '系统管理', type: 'admin' }
      },
      {
        id: '101',
        path: 'audit-group',
        name: 'auditGroup',
        parentId: '100',
        isEnabled: true,
        meta: { title: '安全审计', type: 'admin' }
      },
      {
        id: '102',
        path: 'operation-logs',
        name: 'operationLogs',
        parentId: '101',
        isEnabled: true,
        meta: { title: '操作日志', type: 'admin' }
      },
      {
        id: '103',
        path: 'tags',
        name: 'tags',
        parentId: null,
        isEnabled: true,
        meta: { title: '标签管理', type: 'admin' }
      }
    ];

    const filtered = routeService.filterRoutesPreservingTree(flat, { keyword: '操作日志' });
    const tree = routeService.buildRouteTree(filtered);
    assert.equal(tree.length, 1);
    assert.equal(tree[0].id, '100');
    assert.equal(tree[0].children[0].id, '101');
    assert.equal(tree[0].children[0].children[0].id, '102');
  });
});

describe('API catalog & OpenAPI 3.0.3 builder', () => {
  it('enforces super_admin permission on api-docs endpoints', () => {
    const docEndpoints = apiCatalog.filter((i) => i.path.startsWith('/admin/api-docs'));
    assert.ok(docEndpoints.length >= 2);
    for (const item of docEndpoints) {
      assert.equal(item.authLevel, 'super_admin');
    }
  });

  it('filters catalog across multiple dimensions', () => {
    const res = filterApiCatalog(apiCatalog, {
      method: 'POST,DELETE',
      authLevel: 'super_admin',
      auditLogged: 'true',
      keyword: 'role'
    });
    assert.ok(res.length >= 2);
    assert.ok(res.every((item) => item.authLevel === 'super_admin' && item.auditLogged));
  });

  it('builds valid OpenAPI 3.0.3 spec from catalog', () => {
    assert.equal(toOpenApiPath('/admin/roles/:id/routes'), '/admin/roles/{id}/routes');
    const spec = buildOpenApiSpec(apiCatalog);
    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.paths['/health']);
    assert.ok(spec.paths['/api/v1/admin/roles/{id}/routes']);
    assert.ok(spec.paths['/api/v1/admin/api-docs']);
  });
});
