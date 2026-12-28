/**
 * @fileoverview 企业级 RBAC 角色层级与细粒度权限编码守卫（RbacGuard）
 * @description
 *   统一校验 `@Roles(...)`、`@MinRoleLevel(...)` 与 `@Permissions(...)` 三类授权元数据：
 *   - 角色等级规则：数值越小权限越高（`1` 超级管理员 < `2` 普通管理员 < `3` 普通用户 < `4` 游客）；
 *   - 通过依赖反转 Token `PERMISSION_RESOLVER_TOKEN` 查询角色权限集，使 `common` 层保持零业务模块反向耦合。
 */
import {
  Inject,
  Injectable,
  Optional,
  type CanActivate,
  type ExecutionContext
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MIN_ROLE_LEVEL_KEY, PERMISSIONS_KEY, ROLES_KEY } from '../constants/metadata.constants';
import { AppError } from '../errors/app.error';
import type { AuthenticatedRequest, EntityId, RoleCode, RoleLevel } from '../types';

export const PERMISSION_RESOLVER_TOKEN = Symbol('PERMISSION_RESOLVER_TOKEN');
export type RolePermissionResolver = (roleId?: EntityId) => Promise<string[]>;

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional()
    @Inject(PERMISSION_RESOLVER_TOKEN)
    private readonly resolveRolePermissions?: RolePermissionResolver
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowedRoles = this.reflector.getAllAndOverride<RoleCode[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    const minRoleLevel = this.reflector.getAllAndOverride<RoleLevel | undefined>(
      MIN_ROLE_LEVEL_KEY,
      [context.getHandler(), context.getClass()]
    );
    const requiredPermissions = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (
      (!allowedRoles || allowedRoles.length === 0) &&
      minRoleLevel === undefined &&
      (!requiredPermissions || requiredPermissions.length === 0)
    ) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) {
      throw AppError.unauthorized();
    }

    // 1. 校验 @Roles('super_admin', ...)
    if (allowedRoles && allowedRoles.length > 0) {
      const roleMatched =
        (user.roleCode && allowedRoles.includes(user.roleCode)) ||
        (allowedRoles.includes('super_admin') && Number(user.role) === 1);
      if (!roleMatched) {
        throw AppError.forbidden();
      }
    }

    // 2. 校验 @MinRoleLevel(level)（数值越小等级越高）
    if (minRoleLevel !== undefined) {
      if (typeof user.role !== 'number' || user.role > minRoleLevel) {
        throw AppError.forbidden();
      }
    }

    // 3. 校验 @Permissions('admin:roles', ...)（超级管理员全权限直通）
    if (requiredPermissions && requiredPermissions.length > 0) {
      if (user.roleCode === 'super_admin' || Number(user.role) === 1) {
        return true;
      }

      const permCodes = this.resolveRolePermissions
        ? await this.resolveRolePermissions(user.roleId)
        : user.permissions || [];
      const permSet = new Set(permCodes);
      const allMatched = requiredPermissions.every((code) => permSet.has(code));
      if (!allMatched) {
        throw AppError.forbidden();
      }
    }

    return true;
  }
}
