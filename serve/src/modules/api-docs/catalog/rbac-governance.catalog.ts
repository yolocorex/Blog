/**
 * @fileoverview RBAC 角色权限、动态三级菜单路由、数据字典、操作审计与接口文档目录分片
 */
import type { ApiCatalogEntry } from './api-catalog.types';

export const rbacAndGovernanceCatalog: readonly ApiCatalogEntry[] = [
  {
    id: 'role-list',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'GET',
    path: '/admin/roles',
    summary: '查询角色列表',
    description: '返回角色定义、绑定用户数与授权路由数。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'query', name: 'keyword', type: 'string', required: false, description: '角色名/编码' },
      { in: 'query', name: 'isEnabled', type: 'boolean', required: false, description: '启用状态' }
    ],
    responseExample: [
      { id: '1', code: 'super_admin', name: '超级管理员', level: 1, routeCount: 22 }
    ],
    errorCodes: ['40100', '40300']
  },
  {
    id: 'role-options',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'GET',
    path: '/admin/roles/options',
    summary: '获取启用角色下拉选项',
    description: '供用户管理页角色筛选与分配下拉复用。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: [{ id: '1', code: 'super_admin', name: '超级管理员', level: 1 }],
    errorCodes: ['40100', '40300']
  },
  {
    id: 'role-create',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'POST',
    path: '/admin/roles',
    summary: '新增自定义角色',
    description: '校验 code 与 level 唯一性。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      {
        in: 'body',
        name: 'code',
        type: 'string',
        required: true,
        description: '角色唯一编码',
        example: 'editor'
      },
      {
        in: 'body',
        name: 'name',
        type: 'string',
        required: true,
        description: '角色中文名',
        example: '专栏编辑'
      },
      {
        in: 'body',
        name: 'level',
        type: 'number',
        required: true,
        description: '权限等级整数',
        example: 5
      },
      {
        in: 'body',
        name: 'dataScope',
        type: 'string',
        required: false,
        description: 'ALL | SELF',
        example: 'SELF'
      }
    ],
    responseExample: { id: '100001', code: 'editor', name: '专栏编辑', level: 5 },
    errorCodes: ['40000', '40300', '40900']
  },
  {
    id: 'role-update',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'PUT',
    path: '/admin/roles/:id',
    summary: '编辑角色信息',
    description: '内置角色禁止修改 code / level 及停用超管。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '角色雪花 ID' },
      { in: 'body', name: 'name', type: 'string', required: false, description: '角色名' },
      { in: 'body', name: 'isEnabled', type: 'boolean', required: false, description: '是否启用' }
    ],
    responseExample: { id: '1', name: '超级管理员' },
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'role-delete',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'DELETE',
    path: '/admin/roles/:id',
    summary: '删除自定义角色',
    description: '拦截内置角色及仍绑定用户的角色，事务内清理 role_routes。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '角色雪花 ID' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'role-routes-get',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'GET',
    path: '/admin/roles/:id/routes',
    summary: '查询角色已授权路由 ID 集合',
    description: '供前端角色权限抽屉回显勾选树。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '角色雪花 ID' }
    ],
    responseExample: { roleId: '1', routeIds: ['11', '12', '13'] },
    errorCodes: ['40000', '40300', '40400']
  },
  {
    id: 'role-routes-put',
    module: 'role',
    moduleLabel: '角色权限',
    method: 'PUT',
    path: '/admin/roles/:id/routes',
    summary: '全量保存角色菜单路由授权',
    description: '事务内全量替换 role_routes，防锁死超管核心权限页。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '角色雪花 ID' },
      {
        in: 'body',
        name: 'routeIds',
        type: 'string[]',
        required: true,
        description: '路由雪花 ID 数组',
        example: ['11', '13']
      }
    ],
    responseExample: { roleId: '2', routeIds: ['11', '13'] },
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'route-list',
    module: 'route',
    moduleLabel: '动态路由',
    method: 'GET',
    path: '/admin/routes',
    summary: '查询全部菜单路由配置',
    description: '支持关键词、类型、状态筛选与树形结构返回（asTree=true）。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'keyword',
        type: 'string',
        required: false,
        description: '路径/名称/标题/权限码'
      },
      {
        in: 'query',
        name: 'type',
        type: 'string',
        required: false,
        description: 'admin | category | header | normal'
      },
      { in: 'query', name: 'isEnabled', type: 'boolean', required: false, description: '启用状态' },
      {
        in: 'query',
        name: 'asTree',
        type: 'boolean',
        required: false,
        description: '是否返回树结构',
        example: true
      }
    ],
    responseExample: [{ id: '11', path: 'dashboard', name: 'dashboard', component: 'Dashboard' }],
    errorCodes: ['40100', '40300']
  },
  {
    id: 'route-create',
    module: 'route',
    moduleLabel: '动态路由',
    method: 'POST',
    path: '/admin/routes',
    summary: '新增动态路由节点',
    description: '事务内自动写入 role_routes 初始授权。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'path', type: 'string', required: true, description: '前端路径' },
      { in: 'body', name: 'name', type: 'string', required: true, description: '路由唯一名' },
      {
        in: 'body',
        name: 'component',
        type: 'string',
        required: true,
        description: 'componentMap 键名'
      },
      {
        in: 'body',
        name: 'meta',
        type: 'object',
        required: true,
        description: '{ title, icon, type }'
      }
    ],
    responseExample: { id: '100002', path: 'demo' },
    errorCodes: ['40000', '40300', '40900']
  },
  {
    id: 'route-update',
    module: 'route',
    moduleLabel: '动态路由',
    method: 'PUT',
    path: '/admin/routes/:id',
    summary: '更新动态路由配置',
    description: '含防自引用环校验与唯一性检查。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '路由雪花 ID' },
      { in: 'body', name: 'meta', type: 'object', required: false, description: '元信息' },
      { in: 'body', name: 'sortOrder', type: 'number', required: false, description: '排序权重' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'route-toggle-status',
    module: 'route',
    moduleLabel: '动态路由',
    method: 'PATCH',
    path: '/admin/routes/:id/status',
    summary: '切换路由启用/停用状态',
    description: '禁止停用角色权限与菜单路由核心页。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '路由雪花 ID' },
      {
        in: 'body',
        name: 'isEnabled',
        type: 'boolean',
        required: true,
        description: '启用开关',
        example: true
      }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'route-delete',
    module: 'route',
    moduleLabel: '动态路由',
    method: 'DELETE',
    path: '/admin/routes/:id',
    summary: '删除非内置动态路由',
    description: '拦截内置/分类联动/有子路由记录，事务内清理 role_routes。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '路由雪花 ID' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'dict-public-batch',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'GET',
    path: '/dicts',
    summary: '批量读取启用字典项',
    description: '支持 Single-Flight Redis 缓存与 Fail-Open 回源数据库。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'codes',
        type: 'string',
        required: true,
        description: '逗号分隔字典编码',
        example: 'article_status,http_method'
      }
    ],
    responseExample: { article_status: [{ label: '已发布', value: '1', color: 'success' }] },
    errorCodes: ['40000']
  },
  {
    id: 'dict-public-one',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'GET',
    path: '/dicts/:code',
    summary: '读取单个字典项列表',
    description: '按 sortOrder 升序返回启用中的字典明细。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'code',
        type: 'string',
        required: true,
        description: '字典编码',
        example: 'article_status'
      }
    ],
    responseExample: [
      { id: '102', label: '已发布', value: '1', color: 'success', isDefault: true }
    ],
    errorCodes: []
  },
  {
    id: 'dict-types-list',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'GET',
    path: '/admin/dict-types',
    summary: '查询字典类型列表',
    description: '返回全部字典类型及对应字典项计数。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'query', name: 'keyword', type: 'string', required: false, description: '名称/编码' },
      { in: 'query', name: 'isEnabled', type: 'boolean', required: false, description: '启用状态' }
    ],
    responseExample: [{ id: '1', code: 'article_status', name: '文章状态', itemCount: 3 }],
    errorCodes: ['40100', '40300']
  },
  {
    id: 'dict-types-create',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'POST',
    path: '/admin/dict-types',
    summary: '新增字典类型',
    description: '创建自定义字典分组。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'code', type: 'string', required: true, description: '字典编码' },
      { in: 'body', name: 'name', type: 'string', required: true, description: '字典名称' }
    ],
    responseExample: { id: '100', code: 'custom_status', name: '自定义状态' },
    errorCodes: ['40000', '40300', '40900']
  },
  {
    id: 'dict-items-list',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'GET',
    path: '/admin/dict-items',
    summary: '查询字典明细项列表',
    description: '按 dictTypeId 筛选全部启用/停用字典项。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'dictTypeId',
        type: 'string',
        required: false,
        description: '所属字典类型 ID',
        example: '1'
      }
    ],
    responseExample: [{ id: '101', dictTypeId: '1', label: '草稿', value: '0', color: 'default' }],
    errorCodes: ['40100', '40300']
  },
  {
    id: 'dict-items-create',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'POST',
    path: '/admin/dict-items',
    summary: '新增字典明细项',
    description: '写后立即失效对应 Redis 字典缓存。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      {
        in: 'body',
        name: 'dictTypeId',
        type: 'string',
        required: true,
        description: '所属字典类型 ID'
      },
      { in: 'body', name: 'label', type: 'string', required: true, description: '展示文本' },
      { in: 'body', name: 'value', type: 'string', required: true, description: '存储值' },
      {
        in: 'body',
        name: 'color',
        type: 'string',
        required: false,
        description: 'Tag 颜色',
        example: 'blue'
      }
    ],
    responseExample: { id: '1000', label: '待审核', value: '3', color: 'blue' },
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'audit-logs-list',
    module: 'audit',
    moduleLabel: '审计管理',
    method: 'GET',
    path: '/admin/operation-logs',
    summary: '分页检索操作审计日志',
    description: '支持关键词、模块、状态、链路 ID 与日期范围查询。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'pageNum',
        type: 'number',
        required: false,
        description: '页码',
        example: 1
      },
      {
        in: 'query',
        name: 'pageSize',
        type: 'number',
        required: false,
        description: '每页条数',
        example: 10
      },
      { in: 'query', name: 'module', type: 'string', required: false, description: '业务模块' },
      {
        in: 'query',
        name: 'status',
        type: 'number',
        required: false,
        description: '1 成功 / 0 失败'
      }
    ],
    responseExample: { total: 0, list: [], pageNum: 1, pageSize: 10 },
    errorCodes: ['40100', '40300']
  },
  {
    id: 'audit-logs-prune',
    module: 'audit',
    moduleLabel: '审计管理',
    method: 'DELETE',
    path: '/admin/operation-logs/prune',
    summary: '按天安全归档清理审计日志',
    description:
      '强制保留至少 30 天（30 ~ 3650），同时兼容 JSON Body（{ beforeDays }）与 Query（?beforeDays=90）传参，清理动作自身写入审计日志。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      {
        in: 'body',
        name: 'beforeDays',
        type: 'number',
        required: true,
        description: '清理 N 天前记录（30 ~ 3650，亦支持通过 Query ?beforeDays= 传入）',
        example: 90
      }
    ],
    responseExample: { deletedCount: 0, beforeDays: 90 },
    errorCodes: ['40000', '40300']
  },
  {
    id: 'api-docs-catalog',
    module: 'system',
    moduleLabel: '系统探针',
    method: 'GET',
    path: '/admin/api-docs',
    summary: '获取站内结构化 API 文档目录',
    description: '支持多维度搜索、筛选与在线 Try-it-out 调试（仅超管可见）。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'keyword',
        type: 'string',
        required: false,
        description: '路径/标题/参数关键词'
      },
      { in: 'query', name: 'method', type: 'string', required: false, description: 'HTTP 方法' },
      { in: 'query', name: 'module', type: 'string', required: false, description: '业务模块' },
      { in: 'query', name: 'authLevel', type: 'string', required: false, description: '权限等级' }
    ],
    responseExample: { total: 35, modules: [], items: [] },
    errorCodes: ['40100', '40300']
  },
  {
    id: 'api-docs-openapi',
    module: 'system',
    moduleLabel: '系统探针',
    method: 'GET',
    path: '/admin/api-docs/openapi',
    summary: '导出 OpenAPI 3.0.3 JSON 规范',
    description: '兼容 Postman / Apifox / Swagger 导入。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: {
      openapi: '3.0.3',
      info: { title: 'yolo-blog API', version: '2.0.0' },
      paths: {}
    },
    errorCodes: ['40100', '40300']
  }
];
