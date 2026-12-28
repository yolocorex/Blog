/**
 * @fileoverview 后端核心领域类型契约与 Express 请求上下文扩展定义
 * @description
 *   作为后端全局类型单一数据源（SSOT），与前端 `web/src/api/http/types.ts` 严格对齐：
 *   - 64-bit Snowflake 主键与逻辑外键全链路统一使用 `EntityId = string`（ADR-002）；
 *   - 响应信封统一附带 `requestId` 与毫秒级 `timestamp`；
 *   - Express Request 扩展强类型化 `user`、`requestId`、`auditTargetId` 与临时上传文件路径列表。
 */
import type { Request } from 'express';

/** 64-bit 分布式雪花主键/逻辑外键字符串类型（严禁转为 JS Number 以防 53 位以上精度丢失） */
export type EntityId = string;

/** RBAC 角色权限层级（数值越小权限越高：1 超管 / 2 普通管理员 / 3 普通用户 / 4 游客） */
export type RoleLevel = 1 | 2 | 3 | 4;

/** 标准角色编码联合类型 */
export type RoleCode = 'super_admin' | 'admin' | 'user' | 'guest' | (string & {});

/** JWT AccessToken 载荷与注入 `req.user` 的认证用户上下文声明 */
export interface AuthUserClaims {
  userId: EntityId;
  username: string;
  email: string;
  avatar?: string | null;
  roleId?: EntityId;
  roleCode?: RoleCode;
  roleName?: string;
  role: RoleLevel;
  permissions?: string[];
  banned: boolean;
  jti?: string;
  sessionId?: string;
  tokenType?: 'access' | 'refresh';
  iat?: number;
  exp?: number;
}

/** 统一成功响应 JSON 信封（注意 `code` 固定为字符串 `'200'`） */
export interface ApiSuccessEnvelope<T = unknown> {
  readonly code: '200';
  readonly data: T;
  readonly message: string;
  readonly requestId: string;
  readonly timestamp: number;
}

/** 统一错误响应 JSON 信封 */
export interface ApiErrorEnvelope<T = unknown> {
  readonly code: string;
  readonly data: T | null;
  readonly message: string;
  readonly requestId: string;
  readonly timestamp: number;
}

/** 标准页码分页响应结构 */
export interface PaginatedResult<T> {
  readonly list: T[];
  readonly total: number;
  readonly pageNum: number;
  readonly pageSize: number;
}

/** 基于单调雪花 ID 或复合排序键的 Keyset 游标分页响应结构 */
export interface CursorPaginatedResult<T> {
  readonly list: T[];
  readonly hasMore: boolean;
  readonly nextCursor: {
    readonly lastId: EntityId;
    readonly lastSortValue?: unknown;
  } | null;
}

/** 声明式操作审计日志装饰器配置项 */
export interface AuditLogMetadata {
  /** 业务模块标识（如 auth / user / article / category / tag / route / role / dict / audit 等） */
  readonly module: string;
  /** 动作标识（如 login / create / update / delete / review / lock 等） */
  readonly action: string;
  /** 面向超管审计界面的可读中文描述 */
  readonly description: string;
  /** 目标资源实体类型（可选） */
  readonly targetType?: string | null;
}

/** 声明式 Redis Lua 原子限流装饰器配置项 */
export interface RateLimitMetadata {
  /** Redis 限流键业务前缀 */
  readonly prefix: string;
  /** 固定统计时间窗口（秒），默认 60 */
  readonly windowSeconds?: number;
  /** 窗口内最大允许请求次数，默认 60 */
  readonly max?: number;
  /** 限流维度：默认按客户端 IP；设 `user` 时优先按已认证 userId 限流 */
  readonly dimension?: 'ip' | 'user' | 'ip_and_path';
}

/** 健康探针单项依赖探测结果 */
export interface DependencyHealthStatus {
  readonly status: 'UP' | 'DOWN';
  readonly latencyMs: number;
}

/** 挂载了链路追踪、鉴权用户、审计快照与上传临时文件列表的强类型 Request */
export interface AuthenticatedRequest extends Request {
  requestId?: string;
  user?: AuthUserClaims | null;
  auditOperator?: Partial<AuthUserClaims> | null;
  auditTargetId?: string | null;
  uploadedFilepaths?: string[];
}
