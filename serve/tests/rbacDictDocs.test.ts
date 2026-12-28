/**
 * @fileoverview RBAC 角色/路由树校验、字典 DTO 与 API 文档/OpenAPI 3.0.3 生成器单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../src/common/errors/app.error';
import { apiCatalog } from '../src/modules/api-docs/catalog';
import {
  buildOpenApiSpec,
  filterApiCatalog,
  toOpenApiPath
} from '../src/modules/api-docs/openapi-builder';
import { CreateDictItemDto, CreateDictTypeDto } from '../src/modules/dict/dict.module';
import { CreateRoleDto, ReplaceRoleRoutesDto } from '../src/modules/role/role.module';
import {
  buildRouteTree,
  CreateRouteDto,
  filterRoutesPreservingTree,
  ToggleRouteStatusDto,
  validateRouteHierarchy,
  type RoutePlainNode
} from '../src/modules/route/route.module';
import { validateDto } from './helpers/dto-test.helper';

describe('RBAC / Route / Dict DTOs & Hierarchy Rules', () => {
  it('validates role code format and routeIds array', () => {
    const okRole = validateDto(CreateRoleDto, {
      code: 'column_editor',
      name: '专栏编辑',
      level: 5,
      dataScope: 'SELF'
    });
    assert.equal(okRole.hasError, false);

    const badRole = validateDto(CreateRoleDto, {
      code: 'Bad-Code!',
      name: '非法',
      level: 5
    });
    assert.equal(badRole.hasError, true);

    const okAssign = validateDto(ReplaceRoleRoutesDto, { routeIds: ['11', '13', '16'] });
    assert.equal(okAssign.hasError, false);

    const badAssign = validateDto(ReplaceRoleRoutesDto, { routeIds: ['not-an-id'] });
    assert.equal(badAssign.hasError, true);
  });

  it('validates dict type & item DTOs', () => {
    const okType = validateDto(CreateDictTypeDto, { code: 'article_level', name: '文章分级' });
    assert.equal(okType.hasError, false);

    const okItem = validateDto(CreateDictItemDto, {
      dictTypeId: '1',
      label: '精选',
      value: 'featured',
      color: 'gold'
    });
    assert.equal(okItem.hasError, false);

    const badItem = validateDto(CreateDictItemDto, {
      dictTypeId: 'abc',
      label: '坏项',
      value: 'x'
    });
    assert.equal(badItem.hasError, true);
  });

  it('validates route creation and status toggle DTOs', () => {
    const okRoute = validateDto(CreateRouteDto, {
      path: 'reports',
      name: 'reports',
      component: 'Dashboard',
      permissionCode: 'admin:reports',
      meta: { title: '报表中心', icon: 'DashboardOutlined', type: 'admin' }
    });
    assert.equal(okRoute.hasError, false);

    const okDir = validateDto(CreateRouteDto, {
      path: 'system-group',
      name: 'systemGroup',
      nodeType: 'directory',
      meta: { title: '系统分组', icon: 'SettingOutlined', type: 'admin' }
    });
    assert.equal(okDir.hasError, false);
    assert.equal(okDir.value.component, 'Directory');

    const okToggle = validateDto(ToggleRouteStatusDto, { isEnabled: false });
    assert.equal(okToggle.hasError, false);
  });

  it('enforces max 3-level menu tree depth and prevents parent cycles', () => {
    const nodes = [
      { id: '1', parentId: null },
      { id: '2', parentId: '1' },
      { id: '3', parentId: '2' },
      { id: '10', parentId: null },
      { id: '11', parentId: '10' }
    ];

    assert.doesNotThrow(() => validateRouteHierarchy({ allNodes: nodes, targetParentId: '2' }));

    assert.throws(
      () => validateRouteHierarchy({ allNodes: nodes, targetParentId: '3' }),
      (err: unknown) => err instanceof AppError && err.code === '42200'
    );

    assert.throws(
      () =>
        validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '2',
          movingNodeId: '10'
        }),
      (err: unknown) => err instanceof AppError && err.code === '42200'
    );

    assert.throws(
      () =>
        validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '1',
          movingNodeId: '1'
        }),
      (err: unknown) => err instanceof AppError && err.code === '40900'
    );
    assert.throws(
      () =>
        validateRouteHierarchy({
          allNodes: nodes,
          targetParentId: '3',
          movingNodeId: '1'
        }),
      (err: unknown) => err instanceof AppError && err.code === '40900'
    );
  });

  it('preserves ancestor directory chain when filtering tree routes by keyword', () => {
    const flat: RoutePlainNode[] = [
      {
        id: '100',
        path: 'system',
        name: 'system',
        component: 'Directory',
        permissionCode: null,
        categoryId: null,
        nodeType: 'directory',
        sortOrder: 0,
        parentId: null,
        isEnabled: true,
        meta: { title: '系统管理', type: 'admin' }
      },
      {
        id: '101',
        path: 'audit-group',
        name: 'auditGroup',
        component: 'Directory',
        permissionCode: null,
        categoryId: null,
        nodeType: 'directory',
        sortOrder: 0,
        parentId: '100',
        isEnabled: true,
        meta: { title: '安全审计', type: 'admin' }
      },
      {
        id: '102',
        path: 'operation-logs',
        name: 'operationLogs',
        component: 'OperationLogs',
        permissionCode: 'admin:operation-logs',
        categoryId: null,
        nodeType: 'menu',
        sortOrder: 0,
        parentId: '101',
        isEnabled: true,
        meta: { title: '操作日志', type: 'admin' }
      },
      {
        id: '103',
        path: 'tags',
        name: 'tags',
        component: 'Tags',
        permissionCode: 'admin:tags',
        categoryId: null,
        nodeType: 'menu',
        sortOrder: 0,
        parentId: null,
        isEnabled: true,
        meta: { title: '标签管理', type: 'admin' }
      }
    ];

    const filtered = filterRoutesPreservingTree(flat, { keyword: '操作日志' });
    const tree = buildRouteTree(filtered);
    assert.equal(tree.length, 1);
    assert.equal(tree[0]!.id, '100');
    assert.equal(tree[0]!.children![0]!.id, '101');
    assert.equal(tree[0]!.children![0]!.children![0]!.id, '102');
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
