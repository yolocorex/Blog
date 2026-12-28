/**
 * @fileoverview 系统探针、应用初始化、零 Storage 认证与用户管理 API 目录分片
 * @description 按领域分片维护，彻底消除原 1332 行单文件在多人协同新增接口时的 Git 合并冲突。
 */
import type { ApiCatalogEntry } from './api-catalog.types';

export const systemAndAuthCatalog: readonly ApiCatalogEntry[] = [
  {
    id: 'sys-health',
    module: 'system',
    moduleLabel: '系统探针',
    method: 'GET',
    path: '/health',
    baseType: 'root',
    summary: '服务存活探针',
    description: '校验 Node 事件循环存活，不依赖 PostgreSQL 或 Redis。',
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
    description: '并行带超时探测 PostgreSQL 与 Redis 连通性并输出 latencyMs。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: {
      status: 'READY',
      checks: {
        postgres: { status: 'UP', latencyMs: 3 },
        redis: { status: 'UP', latencyMs: 1 }
      }
    },
    errorCodes: ['50300']
  },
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
  }
];
