/**
 * @fileoverview 企业级声明式控制器装饰器集合
 * @description
 *   将认证豁免、RBAC 角色/权限编码、接口限流、操作审计日志与响应文案统一为声明式元数据，
 *   保持 Controller 代码极简、高可读且便于多人协同 Code Review。
 */
import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import {
  AUDIT_LOG_KEY,
  IS_OPTIONAL_AUTH_KEY,
  IS_PUBLIC_KEY,
  MIN_ROLE_LEVEL_KEY,
  PERMISSIONS_KEY,
  RATE_LIMIT_KEY,
  RESPONSE_MESSAGE_KEY,
  ROLES_KEY,
  SKIP_ENVELOPE_KEY
} from '../constants/metadata.constants';
import type {
  AuditLogMetadata,
  AuthenticatedRequest,
  AuthUserClaims,
  RateLimitMetadata,
  RoleCode,
  RoleLevel
} from '../types';

/**
 * 显式声明公开接口（豁免全局 JwtAuthGuard 的强制登录拦截）
 *
 * @description
 *   默认安全设计（Default-Deny）：未标注 `@Public()` 或 `@OptionalAuth()` 的端点一律要求有效 Bearer AccessToken。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * 声明可选鉴权接口：携带有效 AccessToken 时注入 `req.user`，未登录或过期时静默降级为游客态 `req.user = null`
 */
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

/**
 * 限制允许访问的 RBAC 角色编码列表（如 `@Roles('super_admin')`）
 */
export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);

/**
 * 限制必须具备的 RBAC 菜单/按钮权限编码（`super_admin` 自动放行，其余角色核验 `role_routes` 授权集）
 */
export const Permissions = (...permissionCodes: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissionCodes);

/**
 * 限制角色权限等级门槛（数值越小权限越高：1 超管 / 2 普通管理员 / 3 普通用户）
 */
export const MinRoleLevel = (maxAllowedNumericLevel: RoleLevel) =>
  SetMetadata(MIN_ROLE_LEVEL_KEY, maxAllowedNumericLevel);

/**
 * 挂载声明式操作审计日志 AOP（自动捕获入参脱敏快照、目标资源 ID、耗时与异常错误码，异步 Fail-Open 写库）
 */
export const AuditLog = (metadata: AuditLogMetadata) => SetMetadata(AUDIT_LOG_KEY, metadata);

/**
 * 挂载基于 Redis Lua 脚本的单 RTT 原子固定窗口限流
 */
export const RateLimit = (metadata: RateLimitMetadata) => SetMetadata(RATE_LIMIT_KEY, metadata);

/**
 * 指定统一成功响应信封的 `message` 提示文案（默认 `'操作成功'`）
 */
export const ResponseMessage = (message: string) => SetMetadata(RESPONSE_MESSAGE_KEY, message);

/**
 * 跳过统一响应 JSON 信封包装（专用于二进制文件流下载、ZIP 压缩流或原始 OpenAPI 文档响应）
 */
export const SkipEnvelope = () => SetMetadata(SKIP_ENVELOPE_KEY, true);

/**
 * 参数装饰器：从请求上下文提取当前已认证用户声明 `AuthUserClaims`（或指定字段）
 */
export const CurrentUser = createParamDecorator(
  (field: keyof AuthUserClaims | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user ?? null;
    if (!user) return null;
    return field ? user[field] : user;
  }
);
