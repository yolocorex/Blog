/*
 * @Description: 站内结构化 API 接口目录（单一数据源，同时驱动 ApiDocs 页面与 OpenAPI 3.0.3 导出）
 */

const apiCatalog = [
  // ======================== 系统探针 ========================
  {
    id: 'sys-health',
    module: 'system',
    moduleLabel: '系统探针',
    method: 'GET',
    path: '/health',
    baseType: 'root',
    summary: '服务存活探针',
    description: '校验 Node 事件循环存活，不依赖 MySQL 或 Redis。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { status: 'UP', uptimeSeconds: 120 },
    errorCodes: ['50000']
  },
  {
    id: 'sys-ready',
    module: 'system',
    moduleLabel: '系统探针',
    method: 'GET',
    path: '/ready',
    baseType: 'root',
    summary: '服务就绪探针',
    description: '并行带超时探测 MySQL 与 Redis 连通性并输出 latencyMs。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: {
      status: 'READY',
      checks: { mysql: { status: 'UP', latencyMs: 3 }, redis: { status: 'UP', latencyMs: 1 } }
    },
    errorCodes: ['50300']
  },

  // ======================== 初始化与认证 ========================
  {
    id: 'app-init',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'GET',
    path: '/app/init',
    summary: '应用初始化（用户信息 + RBAC 动态路由）',
    description: '未登录返回游客路由，已登录返回完整角色信息、权限编码集合与授权路由。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: {
      user: {
        userId: '1',
        username: 'yolo',
        roleId: '1',
        roleCode: 'super_admin',
        roleName: '超级管理员',
        role: 1,
        permissions: ['admin:roles', 'admin:routes', 'admin:api-docs']
      },
      routes: []
    },
    errorCodes: ['40400']
  },
  {
    id: 'auth-public-key',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'GET',
    path: '/auth/public-key',
    summary: '获取密码传输加密公钥',
    description:
      '返回 RSA-OAEP-256（SPKI PEM）公钥与 keyId；前端提交登录、注册、重置/修改密码、换绑邮箱前须使用该公钥加密密码为 enc:v1:<keyId>:<base64>。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: {
      keyId: 'a1b2c3d4e5f60708',
      algorithm: 'RSA-OAEP-256',
      publicKey: '-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----'
    },
    errorCodes: ['50000']
  },
  {
    id: 'auth-login',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/login',
    summary: '账号密码登录',
    description: '签发纯内存短效 AccessToken 并写入 HttpOnly RefreshToken Cookie。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: true,
    params: [
      { in: 'body', name: 'username', type: 'string', required: false, description: '用户名' },
      {
        in: 'body',
        name: 'email',
        type: 'string',
        required: false,
        description: '邮箱（与用户名二选一）'
      },
      { in: 'body', name: 'password', type: 'string', required: true, description: '登录密码' }
    ],
    responseExample: {
      userId: '1',
      username: 'yolo',
      roleCode: 'super_admin',
      accessToken: '<jwt>'
    },
    errorCodes: ['40000', '42200', '42900']
  },
  {
    id: 'auth-register',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/register',
    summary: '注册并自动登录',
    description: '校验 6 位邮箱验证码后创建普通用户并建立双 Token 会话。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: true,
    params: [
      { in: 'body', name: 'username', type: 'string', required: true, description: '用户名' },
      { in: 'body', name: 'email', type: 'string', required: true, description: '邮箱' },
      { in: 'body', name: 'code', type: 'string', required: true, description: '6 位邮箱验证码' },
      { in: 'body', name: 'password', type: 'string', required: true, description: '登录密码' }
    ],
    responseExample: { userId: '123456', username: 'demo', roleCode: 'user', accessToken: '<jwt>' },
    errorCodes: ['40000', '40900', '42200', '42900']
  },
  {
    id: 'auth-refresh',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/refresh',
    summary: '静默轮换刷新双 Token',
    description: '基于 HttpOnly Cookie 执行 Refresh Token Rotation 与重放攻击吊销。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: false,
    params: [],
    responseExample: { accessToken: '<new-jwt>', user: { userId: '1', roleCode: 'super_admin' } },
    errorCodes: ['40100', '40101', '40102', '40103', '42900']
  },
  {
    id: 'auth-logout',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/logout',
    summary: '退出登录',
    description: '拉黑当前 AccessToken jti 并清除 Redis 会话与 Refresh Cookie。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: true,
    params: [],
    responseExample: null,
    errorCodes: []
  },
  {
    id: 'auth-email-codes',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/email-codes',
    summary: '发送邮箱验证码',
    description: '受 IP 与邮箱小时频控及 60s 冷却限制。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'body', name: 'email', type: 'string', required: true, description: '目标邮箱' },
      {
        in: 'body',
        name: 'type',
        type: 'string',
        required: true,
        description: 'register | reset | update'
      }
    ],
    responseExample: null,
    errorCodes: ['40000', '40900', '42200', '42900', '50200']
  },
  {
    id: 'auth-password-reset',
    module: 'auth',
    moduleLabel: '认证安全',
    method: 'POST',
    path: '/auth/password-resets',
    summary: '邮箱验证码重置密码',
    description: '重置密码并吊销目标用户所有历史会话。',
    authLevel: 'public',
    rateLimited: true,
    auditLogged: true,
    params: [
      { in: 'body', name: 'email', type: 'string', required: true, description: '已注册邮箱' },
      { in: 'body', name: 'code', type: 'string', required: true, description: '6 位验证码' },
      { in: 'body', name: 'password', type: 'string', required: true, description: '新密码' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40400', '42200', '42900']
  },

  // ======================== 用户中心与用户管理 ========================
  {
    id: 'user-update-profile',
    module: 'user',
    moduleLabel: '用户管理',
    method: 'PATCH',
    path: '/users/me/profile',
    summary: '修改当前用户基础资料',
    description: '严格锁定当前 Token 身份，根绝 IDOR 越权。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'username', type: 'string', required: false, description: '新用户名' },
      { in: 'body', name: 'bio', type: 'string', required: false, description: '个人简介' }
    ],
    responseExample: { accessToken: '<new-jwt>' },
    errorCodes: ['40000', '40100', '40900']
  },
  {
    id: 'admin-users-list',
    module: 'user',
    moduleLabel: '用户管理',
    method: 'GET',
    path: '/admin/users',
    summary: '超管分页查询用户列表',
    description: '支持用户名、RBAC roleId、注册日期与软删除状态筛选。',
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
      {
        in: 'query',
        name: 'username',
        type: 'string',
        required: false,
        description: '用户名关键词'
      },
      { in: 'query', name: 'roleId', type: 'string', required: false, description: '角色雪花 ID' },
      {
        in: 'query',
        name: 'isDeleted',
        type: 'number',
        required: false,
        description: '0 正常 / 1 已删除'
      }
    ],
    responseExample: { total: 1, pageNum: 1, pageSize: 10, list: [] },
    errorCodes: ['40100', '40300']
  },
  {
    id: 'admin-users-update',
    module: 'user',
    moduleLabel: '用户管理',
    method: 'PATCH',
    path: '/admin/users/:id',
    summary: '超管更新用户资料/角色/封禁',
    description: '通过 roleId 绑定 RBAC 角色。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '用户雪花 ID' },
      { in: 'body', name: 'roleId', type: 'string', required: false, description: '新角色雪花 ID' },
      { in: 'body', name: 'banned', type: 'boolean', required: false, description: '是否禁言' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },
  {
    id: 'admin-users-delete',
    module: 'user',
    moduleLabel: '用户管理',
    method: 'DELETE',
    path: '/admin/users/:id',
    summary: '超管软删除用户',
    description: '禁止删除当前登录账号。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '用户雪花 ID' }
    ],
    responseExample: null,
    errorCodes: ['40000', '40300', '40400', '40900']
  },

  // ======================== 文章 / 分类 / 标签 / 收藏 / 看板 ========================
  {
    id: 'article-feed',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/articles/feed',
    summary: '前台文章游标瀑布流',
    description: '基于 (lastSortValue, lastId) 的高性能游标分页接口。',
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
    description: '支持按雪花 ID 获取正文、标签、分类及收藏状态。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '文章雪花 ID' }
    ],
    responseExample: { id: '1', title: '示例文章', viewCount: 100, favoriteCount: 12 },
    errorCodes: ['40000', '40400']
  },
  {
    id: 'article-list',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'GET',
    path: '/articles',
    summary: '分页查询文章列表',
    description: '供后台管理与热门排行榜使用。',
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
    responseExample: { total: 0, list: [], pageNum: 1, pageSize: 10 },
    errorCodes: ['40000']
  },
  {
    id: 'article-create',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'POST',
    path: '/articles',
    summary: '新建/发布文章',
    description: '事务写入文章及 article_tags 关联。',
    authLevel: 'admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'title', type: 'string', required: true, description: '文章标题' },
      { in: 'body', name: 'summary', type: 'string', required: true, description: '文章摘要' },
      { in: 'body', name: 'content', type: 'string', required: true, description: 'Markdown 正文' },
      { in: 'body', name: 'categoryId', type: 'string', required: true, description: '分类雪花 ID' }
    ],
    responseExample: { id: '1' },
    errorCodes: ['40000', '40100', '40300']
  },
  {
    id: 'article-views',
    module: 'article',
    moduleLabel: '文章管理',
    method: 'POST',
    path: '/articles/:id/views',
    summary: '上报文章阅读量',
    description: '原子自增 view_count 并受 Redis 限流保护。',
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
    path: '/favorites',
    summary: '查询当前用户收藏列表',
    description: '仅返回当前登录用户收藏的文章。',
    authLevel: 'auth',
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
    errorCodes: ['40100']
  },
  {
    id: 'dashboard-stats',
    module: 'dashboard',
    moduleLabel: '数据看板',
    method: 'GET',
    path: '/dashboard/stats',
    summary: '获取后台统计看板数据',
    description: '返回文章/用户/分类/标签总量及分布图数据。',
    authLevel: 'admin',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { articleCount: 0, userCount: 1, categoryCount: 8, tagCount: 0 },
    errorCodes: ['40100', '40300']
  },

  // ======================== RBAC 角色管理 ========================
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

  // ======================== 菜单路由管理 ========================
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

  // ======================== 数据字典管理 ========================
  {
    id: 'dict-public-batch',
    module: 'dict',
    moduleLabel: '数据字典',
    method: 'GET',
    path: '/dicts',
    summary: '批量读取启用字典项',
    description: '支持 Redis 缓存与 Fail-Open 回源数据库。',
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

  // ======================== 审计日志与 API 文档 ========================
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
    description: '强制保留至少 30 天，清理动作自身写入审计日志。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      {
        in: 'query',
        name: 'beforeDays',
        type: 'number',
        required: true,
        description: '清理 N 天前记录 (>=30)',
        example: 90
      }
    ],
    responseExample: { deletedCount: 0 },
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
      info: { title: 'yolo-blog API', version: '1.0.0' },
      paths: {}
    },
    errorCodes: ['40100', '40300']
  },
  // ======================== 评论交流模块（Phase 7） ========================
  {
    id: 'comment-article-list',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'GET',
    path: '/articles/:articleId/comments',
    summary: '分页获取文章一级评论（含前 2 条子评预览）',
    description: '支持按最热/最新排序，置顶评论优先展示；已登录用户返回 likedByMe 状态。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'articleId', type: 'string', required: true, description: '文章雪花 ID' },
      { in: 'query', name: 'sort', type: 'string', required: false, description: 'hot | latest' },
      { in: 'query', name: 'pageNum', type: 'number', required: false, description: '页码' },
      { in: 'query', name: 'pageSize', type: 'number', required: false, description: '每页条数' }
    ],
    responseExample: { list: [], total: 0, articleCommentCount: 0 },
    errorCodes: ['40000', '40400']
  },
  {
    id: 'comment-replies-list',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'GET',
    path: '/comments/:id/replies',
    summary: '分页获取某一级评论下的二级子评论',
    description: '支持子评论展开/收起与过多时分页加载。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '一级评论雪花 ID' },
      { in: 'query', name: 'pageNum', type: 'number', required: false, description: '页码' },
      { in: 'query', name: 'pageSize', type: 'number', required: false, description: '每页条数' }
    ],
    responseExample: { list: [], total: 0, pageNum: 1, pageSize: 10 },
    errorCodes: ['40000', '40400']
  },
  {
    id: 'comment-create',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'POST',
    path: '/articles/:articleId/comments',
    summary: '发表评论或回复评论',
    description: '支持一级评论与二级回复（@目标用户），自动触发站内通知与实时推送。',
    authLevel: 'auth',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'articleId', type: 'string', required: true, description: '文章雪花 ID' },
      {
        in: 'body',
        name: 'content',
        type: 'string',
        required: true,
        description: '评论内容（1~500 字）'
      },
      {
        in: 'body',
        name: 'rootCommentId',
        type: 'string',
        required: false,
        description: '所属一级评论 ID'
      }
    ],
    responseExample: { id: '1', content: '写得很好！' },
    errorCodes: ['40000', '40100', '40300', '40400', '42900']
  },
  {
    id: 'comment-like',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'POST',
    path: '/comments/:id/like',
    summary: '点赞评论（幂等）',
    description: '事务原子累加点赞数并通知评论作者。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '评论雪花 ID' }
    ],
    responseExample: { commentId: '1', likedByMe: true, likeCount: 1 },
    errorCodes: ['40000', '40100', '40400']
  },
  {
    id: 'comment-pin',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'PATCH',
    path: '/comments/:id/pin',
    summary: '置顶/取消置顶一级评论',
    description: '仅文章作者或管理员可操作；单篇文章互斥仅保留 1 条置顶。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '一级评论 ID' },
      { in: 'body', name: 'isTop', type: 'boolean', required: true, description: '是否置顶' }
    ],
    responseExample: { commentId: '1', isTop: true },
    errorCodes: ['40000', '40100', '40300', '40400', '42200']
  },
  // ======================== 站内信与私聊模块（Phase 7） ========================
  {
    id: 'notification-list',
    module: 'notification',
    moduleLabel: '站内信',
    method: 'GET',
    path: '/notifications',
    summary: '分页获取站内通知列表',
    description: '支持按分类（interaction/comment/like/favorite/system）与已读状态筛选。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'query', name: 'category', type: 'string', required: false, description: '通知分类' },
      {
        in: 'query',
        name: 'isRead',
        type: 'number',
        required: false,
        description: '0 未读 / 1 已读'
      }
    ],
    responseExample: { list: [], total: 0 },
    errorCodes: ['40100']
  },
  {
    id: 'notification-unread-summary',
    module: 'notification',
    moduleLabel: '站内信',
    method: 'GET',
    path: '/notifications/unread-summary',
    summary: '获取当前用户未读消息汇总',
    description: '返回总未读数、互动通知未读、私聊未读与系统通知未读。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { totalUnread: 0, interactionUnread: 0, dmUnread: 0, systemUnread: 0 },
    errorCodes: ['40100']
  },
  {
    id: 'dm-conversation-list',
    module: 'dm',
    moduleLabel: '用户私聊',
    method: 'GET',
    path: '/dm/conversations',
    summary: '获取当前用户的私聊会话列表',
    description: '按最后消息时间倒序返回会话与未读数。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: [],
    errorCodes: ['40100']
  },
  {
    id: 'dm-message-send',
    module: 'dm',
    moduleLabel: '用户私聊',
    method: 'POST',
    path: '/dm/conversations/:id/messages',
    summary: '发送一对一私聊消息',
    description: '实时推送给在线对方并累加未读计数。',
    authLevel: 'auth',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '会话雪花 ID' },
      { in: 'body', name: 'content', type: 'string', required: true, description: '私聊内容' }
    ],
    responseExample: { id: '1', content: '你好！' },
    errorCodes: ['40000', '40100', '40300', '42900']
  },
  // ======================== 系统公告模块（Phase 7） ========================
  {
    id: 'announcement-active',
    module: 'announcement',
    moduleLabel: '系统公告',
    method: 'GET',
    path: '/announcements/active',
    summary: '获取前台生效中的横幅公告与未读弹窗公告',
    description: '公开可访问，登录用户自动结合 announcement_reads 过滤已读弹窗。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { banners: [], modals: [] },
    errorCodes: []
  },
  {
    id: 'announcement-admin-create',
    module: 'announcement',
    moduleLabel: '系统公告',
    method: 'POST',
    path: '/admin/announcements',
    summary: '后台新建系统公告（仅超管）',
    description: '支持草稿或立即发布，发布后全站 WebSocket 实时广播。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'title', type: 'string', required: true, description: '公告标题' },
      { in: 'body', name: 'content', type: 'string', required: true, description: '公告正文' },
      {
        in: 'body',
        name: 'level',
        type: 'string',
        required: false,
        description: 'info/warning/important'
      },
      {
        in: 'body',
        name: 'displayMode',
        type: 'string',
        required: false,
        description: 'banner/modal/both'
      }
    ],
    responseExample: { id: '1', title: '系统维护公告' },
    errorCodes: ['40000', '40100', '40300']
  }
];

module.exports = apiCatalog;
