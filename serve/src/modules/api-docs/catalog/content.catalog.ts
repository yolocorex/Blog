/**
 * @fileoverview 文章、分类、标签、收藏夹与数据看板 API 目录分片
 */
import type { ApiCatalogEntry } from './api-catalog.types';

export const contentCatalog: readonly ApiCatalogEntry[] = [
  {
    id: 'article-feed',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/articles',
    summary: '前台文章游标瀑布流',
    description: '基于 (lastSortValue, lastId) 的高性能 Keyset 游标分页接口。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'query', name: 'keyword', type: 'string', required: false, description: '关键词搜索' },
      { in: 'query', name: 'categoryId', type: 'string', required: false, description: '分类 ID' },
      { in: 'query', name: 'tagId', type: 'string', required: false, description: '标签 ID' },
      {
        in: 'query',
        name: 'sort',
        type: 'string',
        required: false,
        description: 'new | hot',
        example: 'new'
      },
      {
        in: 'query',
        name: 'limit',
        type: 'number',
        required: false,
        description: '单页条数',
        example: 10
      }
    ],
    responseExample: { list: [], nextCursor: null, hasMore: false },
    errorCodes: ['40000']
  },
  {
    id: 'article-detail',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/articles/:id',
    summary: '获取文章详情',
    description: '按雪花 ID 获取 AES-256-GCM 动态加密正文信封、标签、分类及收藏状态。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '文章雪花 ID' }
    ],
    responseExample: { id: '1', title: '示例文章', viewCount: 100, favoriteCount: 12 },
    errorCodes: ['40000', '40400', '42900']
  },
  {
    id: 'article-list',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/admin/articles',
    summary: '后台分页查询文章列表',
    description: '两步延迟关联分页，物理排除大字段 content，普通管理员严格隔离本人文章。',
    authLevel: 'admin',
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
      }
    ],
    responseExample: { total: 0, list: [], pageNum: 1, pageSize: 10 },
    errorCodes: ['40000', '40100', '40300']
  },
  {
    id: 'article-create',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'POST',
    path: '/articles',
    summary: '新建/发布文章',
    description: '事务写入文章及 article_tags 关联，支持全站先审后发流。',
    authLevel: 'admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'title', type: 'string', required: true, description: '文章标题' },
      { in: 'body', name: 'summary', type: 'string', required: true, description: '文章摘要' },
      { in: 'body', name: 'content', type: 'string', required: true, description: 'Markdown 正文' },
      { in: 'body', name: 'categoryId', type: 'string', required: true, description: '分类雪花 ID' }
    ],
    responseExample: { id: '1', status: 1 },
    errorCodes: ['40000', '40100', '40300', '40900']
  },
  {
    id: 'article-views',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'POST',
    path: '/articles/:id/views',
    summary: '上报文章阅读量',
    description: 'PostgreSQL 行内原子自增 view_count 并受 Redis Lua 限流保护。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '文章雪花 ID' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40400', '42900']
  },
  {
    id: 'category-list',
    module: 'category',
    moduleLabel: '分类管理',
    method: 'GET',
    path: '/categories',
    summary: '分页查询文章分类',
    description: '按 sortOrder ASC, id ASC 稳定排序。',
    authLevel: 'public',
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
      }
    ],
    responseExample: { total: 8, list: [] },
    errorCodes: []
  },
  {
    id: 'tag-list',
    module: 'tag',
    moduleLabel: '标签管理',
    method: 'GET',
    path: '/tags',
    summary: '分页查询文章标签',
    description: '支持按名称关键词检索标签。',
    authLevel: 'public',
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
      }
    ],
    responseExample: { total: 0, list: [] },
    errorCodes: []
  },
  {
    id: 'favorite-list',
    module: 'favorite',
    moduleLabel: '收藏管理',
    method: 'GET',
    path: '/favorites/articles',
    summary: '游标查询当前用户收藏列表',
    description: '仅返回当前登录用户收藏的已发布文章。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'limit',
        type: 'number',
        required: false,
        description: '单次拉取条数',
        example: 10
      }
    ],
    responseExample: { list: [], nextCursor: null, hasMore: false },
    errorCodes: ['40100']
  },
  {
    id: 'dashboard-stats',
    module: 'dashboard',
    moduleLabel: '数据看板',
    method: 'GET',
    path: '/admin/dashboard/stats',
    summary: '获取后台统计看板数据',
    description: '支持超管全站视图与创作者个人视图严格隔离、环比与 84 天热力矩阵。',
    authLevel: 'admin',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'range',
        type: 'string',
        required: false,
        description: '7d | 30d',
        example: '7d'
      },
      {
        in: 'query',
        name: 'view',
        type: 'string',
        required: false,
        description: 'all | self',
        example: 'all'
      }
    ],
    responseExample: { scope: 'all', range: '7d', overview: {} },
    errorCodes: ['40100', '40300']
  }
];
