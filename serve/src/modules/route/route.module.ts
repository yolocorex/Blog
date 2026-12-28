/**
 * @fileoverview 动态三级菜单与路由权限管理模块（RouteModule）
 * @description
 *   核心算法与架构不变量：
 *   1. 前后台统一支持最多三级菜单树（`MAX_ROUTE_DEPTH = 3`），任何新增或移动节点均经由纯函数
 *      `validateRouteHierarchy` 强校验深度上限与父子环路引用；
 *   2. 关键词/状态筛选树视图通过 `filterRoutesPreservingTree` 自动补齐命中的 2/3 级节点的祖先目录链；
 *   3. 支持接收外部传入的 `EntityManager` 参与 `CategoryModule` 分类增删改的跨表原子联动（ADR-003）。
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested
} from 'class-validator';
import { In, Not, type EntityManager, type FindOptionsWhere, type Repository } from 'typeorm';
import { AuditLog, ResponseMessage, Roles } from '../../common/decorators';
import { IsSnowflakeId } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { withDynamicMessage } from '../../common/interceptors/response-transform.interceptor';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { EntityId } from '../../common/types';
import {
  RoleEntity,
  RoleRouteEntity,
  RouteEntity,
  type RouteMetaJson
} from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { TransactionService } from '../../database/transaction.service';
import { ROLE_PERM_CACHE_PREFIX } from '../role/role.module';

export const MAX_ROUTE_DEPTH = 3;

export interface RoutePlainNode {
  id: EntityId;
  path: string;
  name: string;
  component: string;
  permissionCode: string | null;
  categoryId: EntityId | null;
  meta: RouteMetaJson;
  nodeType: string;
  parentId: EntityId | null;
  sortOrder: number;
  isEnabled?: boolean;
  isBuiltin?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
  children?: RoutePlainNode[];
}

/**
 * 纯函数：将扁平路由列表构建为父子树形结构（安全兜底孤儿节点并剔除空 `children` 数组）
 */
export function buildRouteTree(flatRoutes: readonly RoutePlainNode[]): RoutePlainNode[] {
  const nodeMap = new Map<string, RoutePlainNode & { children: RoutePlainNode[] }>();
  const roots: Array<RoutePlainNode & { children: RoutePlainNode[] }> = [];

  for (const item of flatRoutes) {
    nodeMap.set(String(item.id), { ...item, children: [] });
  }

  for (const node of nodeMap.values()) {
    const parentId = node.parentId ? String(node.parentId) : null;
    if (parentId && parentId !== String(node.id) && nodeMap.has(parentId)) {
      nodeMap.get(parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const pruneEmptyChildren = (
    list: Array<RoutePlainNode & { children: RoutePlainNode[] }>
  ): RoutePlainNode[] =>
    list.map((node) => {
      if (node.children.length === 0) {
        const { children: _unused, ...rest } = node;
        return rest;
      }
      return {
        ...node,
        children: pruneEmptyChildren(
          node.children as Array<RoutePlainNode & { children: RoutePlainNode[] }>
        )
      };
    });

  return pruneEmptyChildren(roots);
}

/**
 * 纯函数：在完整保留祖先目录链的前提下对扁平路由节点按类型、启用态与关键词进行树感知筛选
 */
export function filterRoutesPreservingTree(
  allNodes: readonly RoutePlainNode[],
  filters: { type?: string; isEnabled?: string | boolean | number; keyword?: string } = {}
): RoutePlainNode[] {
  const { type, isEnabled, keyword } = filters;
  const baseNodes = type ? allNodes.filter((item) => item.meta?.type === type) : [...allNodes];
  const hasEnabledFilter = isEnabled !== undefined && isEnabled !== '';
  const targetEnabled = hasEnabledFilter
    ? isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1
    : null;
  const kw = keyword ? String(keyword).trim().toLowerCase() : '';

  if (!hasEnabledFilter && !kw) {
    return baseNodes;
  }

  const byId = new Map<string, RoutePlainNode>();
  const childrenById = new Map<string, string[]>();
  for (const node of baseNodes) {
    const id = String(node.id);
    const pid = node.parentId ? String(node.parentId) : null;
    byId.set(id, node);
    if (pid) {
      const list = childrenById.get(pid) || [];
      list.push(id);
      childrenById.set(pid, list);
    }
  }

  const matchedIds = new Set<string>();
  for (const node of baseNodes) {
    const okEnabled = !hasEnabledFilter || Boolean(node.isEnabled) === targetEnabled;
    const okKeyword =
      !kw ||
      [node.path, node.name, node.permissionCode || '', node.meta?.title || '']
        .join(' ')
        .toLowerCase()
        .includes(kw);
    if (okEnabled && okKeyword) {
      matchedIds.add(String(node.id));
    }
  }

  const keepIds = new Set<string>(matchedIds);
  for (const id of matchedIds) {
    let cursor = byId.get(id)?.parentId ? String(byId.get(id)!.parentId) : null;
    const guard = new Set<string>([id]);
    while (cursor && byId.has(cursor) && !guard.has(cursor)) {
      guard.add(cursor);
      keepIds.add(cursor);
      cursor = byId.get(cursor)?.parentId ? String(byId.get(cursor)!.parentId) : null;
    }
  }

  if (kw && !hasEnabledFilter) {
    const addDescendants = (pid: string, guard = new Set<string>()): void => {
      if (guard.has(pid)) return;
      guard.add(pid);
      for (const cid of childrenById.get(pid) || []) {
        keepIds.add(cid);
        addDescendants(cid, guard);
      }
    };
    for (const id of matchedIds) {
      if ((childrenById.get(id) || []).length > 0) {
        addDescendants(id);
      }
    }
  }

  return baseNodes.filter((node) => keepIds.has(String(node.id)));
}

/**
 * 纯函数：强校验菜单树深度上限（默认最多 3 级）并检测自指与子孙环路引用
 *
 * @throws {AppError} `40400` 父节点不存在 | `40900` 自指或循环引用 | `42200` 层级超出 3 级上限
 */
export function validateRouteHierarchy(params: {
  allNodes: ReadonlyArray<{ id: EntityId; parentId: EntityId | null }>;
  targetParentId: EntityId | null;
  movingNodeId?: EntityId | null;
  maxDepth?: number;
}): void {
  const { allNodes, targetParentId, movingNodeId = null, maxDepth = MAX_ROUTE_DEPTH } = params;
  if (!targetParentId) return;

  const parentIdStr = String(targetParentId);
  const movingIdStr = movingNodeId ? String(movingNodeId) : null;

  if (movingIdStr && parentIdStr === movingIdStr) {
    throw AppError.conflict('父级菜单不能指向自身');
  }

  const parentById = new Map<string, string | null>();
  const childrenById = new Map<string, string[]>();
  for (const node of allNodes) {
    const id = String(node.id);
    const pid = node.parentId ? String(node.parentId) : null;
    parentById.set(id, pid);
    if (pid) {
      const arr = childrenById.get(pid) || [];
      arr.push(id);
      childrenById.set(pid, arr);
    }
  }

  if (!parentById.has(parentIdStr)) {
    throw AppError.notFound('指定的父级菜单不存在');
  }

  // 1. 沿目标父链上溯检测环路并统计父节点深度
  let parentDepth = 0;
  let cursor: string | null = parentIdStr;
  const visited = new Set<string>();
  while (cursor) {
    if (visited.has(cursor)) {
      throw AppError.conflict('菜单层级存在循环引用');
    }
    if (movingIdStr && cursor === movingIdStr) {
      throw AppError.conflict('父级菜单不能选择当前菜单的子孙节点');
    }
    visited.add(cursor);
    parentDepth += 1;
    cursor = parentById.get(cursor) ?? null;
  }

  // 2. 计算待移动节点自身携带的最大子树高度
  const calcSubtreeHeight = (nodeId: string, guard = new Set<string>()): number => {
    if (guard.has(nodeId)) return 1;
    guard.add(nodeId);
    const kids = childrenById.get(nodeId) || [];
    if (kids.length === 0) return 1;
    let maxChild = 0;
    for (const kid of kids) {
      maxChild = Math.max(maxChild, calcSubtreeHeight(kid, new Set(guard)));
    }
    return 1 + maxChild;
  };

  const subtreeHeight = movingIdStr ? calcSubtreeHeight(movingIdStr) : 1;
  if (parentDepth + subtreeHeight > maxDepth) {
    throw AppError.business(
      `菜单层级最多支持 ${maxDepth} 级（当前组合将达到 ${parentDepth + subtreeHeight} 级）`
    );
  }
}

export class RouteMetaDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64, { message: '路由标题长度需在 1~64 字符之间' })
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  icon?: string;

  @IsIn(['category', 'header', 'normal', 'admin'], {
    message: 'meta.type 必须是 category / header / normal / admin 之一'
  })
  type!: 'category' | 'header' | 'normal' | 'admin';

  @IsOptional()
  categoryId?: EntityId | null;
}

export class ListRoutesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  @IsIn(['category', 'header', 'normal', 'admin', ''])
  type?: string;

  @IsOptional()
  isEnabled?: string | boolean | number;

  @IsOptional()
  asTree?: string | boolean;
}

export class CreateRouteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 128)
  path!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  name!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  component?: string = 'Directory';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  permissionCode?: string | null;

  @IsOptional()
  parentId?: EntityId | null;

  @IsOptional()
  categoryId?: EntityId | null;

  @IsOptional()
  @IsIn(['directory', 'menu', 'page', 'button'])
  nodeType?: 'directory' | 'menu' | 'page' | 'button' = 'menu';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number = 0;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean = true;

  @IsObject()
  @ValidateNested()
  @Type(() => RouteMetaDto)
  meta!: RouteMetaDto;

  @IsOptional()
  @IsArray()
  @IsSnowflakeId({ each: true })
  grantRoleIds?: EntityId[];
}

export class UpdateRouteDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 128)
  path?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  name?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  component?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  permissionCode?: string | null;

  @IsOptional()
  parentId?: EntityId | null;

  @IsOptional()
  @IsIn(['directory', 'menu', 'page', 'button'])
  nodeType?: 'directory' | 'menu' | 'page' | 'button';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RouteMetaDto)
  meta?: RouteMetaDto;
}

export class ToggleRouteStatusDto {
  @IsBoolean({ message: 'isEnabled 必须是布尔值' })
  isEnabled!: boolean;
}

@Injectable()
export class RouteService {
  constructor(
    @InjectRepository(RouteEntity)
    private readonly routeRepo: Repository<RouteEntity>,
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleRouteEntity)
    private readonly roleRouteRepo: Repository<RoleRouteEntity>,
    private readonly transactionService: TransactionService,
    private readonly cacheService: CacheService
  ) {}

  private toPlainRoute(row: RouteEntity): RoutePlainNode {
    return {
      id: String(row.id),
      path: row.path,
      name: row.name,
      component: row.component,
      permissionCode: row.permissionCode ?? null,
      categoryId: row.categoryId ? String(row.categoryId) : null,
      meta: row.meta || {},
      nodeType: row.nodeType,
      parentId: row.parentId ? String(row.parentId) : null,
      sortOrder: row.sortOrder,
      isEnabled: row.isEnabled,
      isBuiltin: row.isBuiltin,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  /**
   * 创建动态路由节点（支持外部事务传入以配合分类模块原子创建分类路由，并自动建立 `role_routes` 授权）
   */
  public async createRoute(
    input: {
      path: string;
      name: string;
      component?: string;
      permissionCode?: string | null;
      categoryId?: EntityId | null;
      meta: RouteMetaJson;
      nodeType?: string;
      parentId?: EntityId | null;
      sortOrder?: number;
      isEnabled?: boolean;
      isBuiltin?: boolean;
      grantRoleIds?: EntityId[] | null;
    },
    externalManager?: EntityManager
  ): Promise<RoutePlainNode> {
    const runWork = async (manager: EntityManager): Promise<RoutePlainNode> => {
      const routeRepo = manager.getRepository(RouteEntity);
      const roleRepo = manager.getRepository(RoleEntity);
      const roleRouteRepo = manager.getRepository(RoleRouteEntity);

      const normalizedPerm = input.permissionCode ? String(input.permissionCode).trim() : null;
      const dupConditions: FindOptionsWhere<RouteEntity>[] = [
        { path: input.path },
        { name: input.name }
      ];
      if (normalizedPerm) {
        dupConditions.push({ permissionCode: normalizedPerm });
      }
      const dup = await routeRepo.findOne({ where: dupConditions });
      if (dup) {
        if (dup.path === input.path) throw AppError.conflict('路由 path 已存在');
        if (dup.name === input.name) throw AppError.conflict('路由 name 已存在');
        throw AppError.conflict('权限编码 permissionCode 已存在');
      }

      const normalizedParentId =
        input.parentId && String(input.parentId).trim() ? String(input.parentId).trim() : null;
      if (normalizedParentId) {
        const allNodes = await routeRepo.find({ select: ['id', 'parentId', 'meta'] });
        const parentRow = allNodes.find((n) => String(n.id) === normalizedParentId);
        if (!parentRow) throw AppError.notFound('指定的父级菜单不存在');
        if (parentRow.meta?.type && input.meta?.type && parentRow.meta.type !== input.meta.type) {
          throw AppError.business('子菜单的路由类型必须与父级菜单保持一致');
        }
        validateRouteHierarchy({
          allNodes: allNodes.map((n) => ({
            id: String(n.id),
            parentId: n.parentId ? String(n.parentId) : null
          })),
          targetParentId: normalizedParentId,
          movingNodeId: null
        });
      }

      const nodeType = input.nodeType || 'menu';
      const resolvedComponent =
        nodeType === 'directory' ? 'Directory' : input.component || 'Directory';

      const created = routeRepo.create({
        path: input.path,
        name: input.name,
        component: resolvedComponent,
        permissionCode: normalizedPerm,
        categoryId:
          input.categoryId && String(input.categoryId).trim()
            ? String(input.categoryId).trim()
            : null,
        meta: input.meta,
        nodeType,
        parentId: normalizedParentId,
        sortOrder: input.sortOrder ?? 0,
        isEnabled: input.isEnabled ?? true,
        isBuiltin: input.isBuiltin ?? false
      });
      const saved = await routeRepo.save(created);
      const plain = this.toPlainRoute(saved);

      let targetRoleIds = Array.isArray(input.grantRoleIds) ? input.grantRoleIds.map(String) : null;
      if (!targetRoleIds) {
        if (input.meta?.type === 'category' || input.meta?.type === 'header') {
          const allRoles = await roleRepo.find({ select: ['id'] });
          targetRoleIds = allRoles.map((r) => String(r.id));
        } else {
          const superAdmin = await roleRepo.findOne({
            select: ['id'],
            where: { code: 'super_admin' }
          });
          targetRoleIds = superAdmin ? [String(superAdmin.id)] : ['1'];
        }
      }

      if (targetRoleIds.length > 0) {
        await roleRouteRepo
          .createQueryBuilder()
          .insert()
          .into(RoleRouteEntity)
          .values(
            Array.from(new Set(targetRoleIds)).map((roleId) => ({ roleId, routeId: plain.id }))
          )
          .orIgnore()
          .execute();
      }

      return plain;
    };

    const result = externalManager
      ? await runWork(externalManager)
      : await this.transactionService.runInTransaction(runWork);
    await this.cacheService.delByPrefix(ROLE_PERM_CACHE_PREFIX);
    return result;
  }

  /**
   * 按角色 ID 或角色编码查询该角色可访问的全部启用动态路由（自动补齐已授权子节点的启用祖先目录链）
   */
  public async getRoutes(params: {
    roleId?: EntityId | null;
    roleCode?: string | null;
  }): Promise<RoutePlainNode[]> {
    let targetRoleId = params.roleId ? String(params.roleId) : null;
    if (!targetRoleId && params.roleCode) {
      const roleRow = await this.roleRepo.findOne({
        select: ['id'],
        where: { code: String(params.roleCode), isEnabled: true }
      });
      targetRoleId = roleRow ? String(roleRow.id) : null;
    }
    if (!targetRoleId) return [];

    const links = await this.roleRouteRepo.find({
      select: ['routeId'],
      where: { roleId: targetRoleId }
    });
    const grantedIds = new Set(links.map((l) => String(l.routeId)));
    if (grantedIds.size === 0) return [];

    const allEnabled = await this.routeRepo.find({
      where: { isEnabled: true },
      order: { parentId: 'ASC', sortOrder: 'ASC', id: 'ASC' }
    });

    const enabledMap = new Map<string, RoutePlainNode>();
    for (const r of allEnabled) {
      const plain = this.toPlainRoute(r);
      delete plain.isEnabled;
      delete plain.isBuiltin;
      delete plain.createdAt;
      delete plain.updatedAt;
      enabledMap.set(plain.id, plain);
    }

    const finalIds = new Set<string>();
    for (const id of grantedIds) {
      if (!enabledMap.has(id)) continue;
      const chain: string[] = [];
      let cursor: string | null = id;
      let broken = false;
      let depthGuard = 0;
      while (cursor && depthGuard < MAX_ROUTE_DEPTH + 2) {
        const node = enabledMap.get(cursor);
        if (!node) {
          broken = true;
          break;
        }
        chain.push(cursor);
        cursor = node.parentId;
        depthGuard += 1;
      }
      if (!broken) {
        for (const cid of chain) finalIds.add(cid);
      }
    }

    return Array.from(enabledMap.values()).filter((item) => finalIds.has(item.id));
  }

  /** 后台查询全部路由（支持扁平列表或 1~3 级树形返回） */
  public async listRoutes(
    params: {
      keyword?: string;
      type?: string;
      isEnabled?: string | boolean | number;
      asTree?: boolean;
    } = {}
  ): Promise<RoutePlainNode[]> {
    const rows = await this.routeRepo.find({
      order: { parentId: 'ASC', sortOrder: 'ASC', id: 'ASC' }
    });
    let list = rows.map((row) => this.toPlainRoute(row));

    if (params.asTree) {
      const treeFiltered = filterRoutesPreservingTree(list, {
        type: params.type,
        isEnabled: params.isEnabled,
        keyword: params.keyword
      });
      return buildRouteTree(treeFiltered);
    }

    if (params.type) {
      list = list.filter((item) => item.meta?.type === params.type);
    }
    if (params.isEnabled !== undefined && params.isEnabled !== '') {
      const targetEnabled =
        params.isEnabled === true || params.isEnabled === 'true' || Number(params.isEnabled) === 1;
      list = list.filter((item) => Boolean(item.isEnabled) === targetEnabled);
    }
    if (params.keyword && params.keyword.trim()) {
      const kw = params.keyword.trim().toLowerCase();
      list = list.filter((item) =>
        [item.path, item.name, item.permissionCode || '', item.meta?.title || '']
          .join(' ')
          .toLowerCase()
          .includes(kw)
      );
    }
    return list;
  }

  /** 更新动态路由节点（支持按主键 `id` 或联动索引列 `categoryId` 更新） */
  public async updateRoute(
    input: {
      id?: EntityId;
      categoryId?: EntityId;
      path?: string;
      name?: string;
      component?: string;
      permissionCode?: string | null;
      meta?: RouteMetaJson;
      nodeType?: string;
      parentId?: EntityId | null;
      sortOrder?: number;
      isEnabled?: boolean;
    },
    externalManager?: EntityManager
  ): Promise<boolean> {
    const repo = externalManager ? externalManager.getRepository(RouteEntity) : this.routeRepo;
    const whereOpt: FindOptionsWhere<RouteEntity> = input.id
      ? { id: String(input.id) }
      : { categoryId: String(input.categoryId) };

    const existing = await repo.findOne({ where: whereOpt });
    if (!existing) {
      if (input.id) throw AppError.notFound('路由不存在');
      return false;
    }

    const currentId = String(existing.id);

    if (input.path !== undefined && input.path !== existing.path) {
      const dup = await repo.findOne({ where: { path: input.path, id: Not(currentId) } });
      if (dup) throw AppError.conflict('路由 path 已存在');
    }
    if (input.name !== undefined && input.name !== existing.name) {
      const dup = await repo.findOne({ where: { name: input.name, id: Not(currentId) } });
      if (dup) throw AppError.conflict('路由 name 已存在');
    }
    if (input.permissionCode !== undefined && input.permissionCode !== existing.permissionCode) {
      const normalizedPerm = input.permissionCode ? String(input.permissionCode).trim() : null;
      if (normalizedPerm) {
        const dup = await repo.findOne({
          where: { permissionCode: normalizedPerm, id: Not(currentId) }
        });
        if (dup) throw AppError.conflict('权限编码 permissionCode 已存在');
      }
    }

    if (input.parentId !== undefined) {
      const nextParentId =
        input.parentId && String(input.parentId).trim() ? String(input.parentId).trim() : null;
      if (nextParentId) {
        const allNodes = await repo.find({ select: ['id', 'parentId', 'meta'] });
        const parentRow = allNodes.find((n) => String(n.id) === nextParentId);
        if (!parentRow) throw AppError.notFound('指定的父级菜单不存在');
        const nextType = input.meta?.type || existing.meta?.type;
        if (parentRow.meta?.type && nextType && parentRow.meta.type !== nextType) {
          throw AppError.business('子菜单的路由类型必须与父级菜单保持一致');
        }
        validateRouteHierarchy({
          allNodes: allNodes.map((n) => ({
            id: String(n.id),
            parentId: n.parentId ? String(n.parentId) : null
          })),
          targetParentId: nextParentId,
          movingNodeId: currentId
        });
      }
    }

    if (
      input.isEnabled === false &&
      existing.permissionCode &&
      ['admin:roles', 'admin:routes'].includes(existing.permissionCode)
    ) {
      throw AppError.conflict('不能停用核心权限配置菜单');
    }

    const patch: Partial<RouteEntity> = {};
    if (input.path !== undefined) patch.path = input.path;
    if (input.name !== undefined) patch.name = input.name;
    if (input.nodeType !== undefined) patch.nodeType = input.nodeType;
    if (input.component !== undefined) {
      patch.component =
        (input.nodeType || existing.nodeType) === 'directory' ? 'Directory' : input.component;
    } else if (input.nodeType === 'directory') {
      patch.component = 'Directory';
    }
    if (input.permissionCode !== undefined) {
      patch.permissionCode = input.permissionCode ? String(input.permissionCode).trim() : null;
    }
    if (input.meta !== undefined) patch.meta = input.meta;
    if (input.parentId !== undefined) {
      patch.parentId =
        input.parentId && String(input.parentId).trim() ? String(input.parentId).trim() : null;
    }
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
    if (input.isEnabled !== undefined) patch.isEnabled = input.isEnabled;

    const res = await repo.update({ id: currentId }, patch);
    await this.cacheService.delByPrefix(ROLE_PERM_CACHE_PREFIX);
    return (res.affected ?? 0) > 0;
  }

  /** 按主键 `id` 或批量 `categoryIds` 删除路由并显式清理 `role_routes` 关联 */
  public async deleteRoute(
    params: { id?: EntityId; categoryIds?: EntityId[] },
    externalManager?: EntityManager
  ): Promise<boolean> {
    const runDelete = async (manager: EntityManager): Promise<boolean> => {
      const routeRepo = manager.getRepository(RouteEntity);
      const roleRouteRepo = manager.getRepository(RoleRouteEntity);

      if (params.id) {
        const routeId = String(params.id);
        const existing = await routeRepo.findOne({ where: { id: routeId } });
        if (!existing) throw AppError.notFound('路由不存在');
        if (existing.isBuiltin) throw AppError.conflict('系统内置路由不允许删除');
        if (existing.categoryId) {
          throw AppError.conflict('分类联动路由请前往「分类管理」删除');
        }
        const childCount = await routeRepo.count({ where: { parentId: routeId } });
        if (childCount > 0) {
          throw AppError.conflict('该菜单下存在子菜单，请先删除或移出子菜单');
        }

        await roleRouteRepo.delete({ routeId });
        await routeRepo.delete({ id: routeId });
        return true;
      }

      if (!Array.isArray(params.categoryIds) || params.categoryIds.length === 0) return false;
      const targets = await routeRepo.find({
        select: ['id'],
        where: { categoryId: In(params.categoryIds.map(String)) }
      });
      const routeIds = targets.map((t) => String(t.id));
      if (routeIds.length === 0) return false;

      await roleRouteRepo.delete({ routeId: In(routeIds) });
      const res = await routeRepo.delete({ id: In(routeIds) });
      return (res.affected ?? 0) > 0;
    };

    const result = externalManager
      ? await runDelete(externalManager)
      : await this.transactionService.runInTransaction(runDelete);
    await this.cacheService.delByPrefix(ROLE_PERM_CACHE_PREFIX);
    return result;
  }
}

@Controller('admin/routes')
@Roles('super_admin')
export class RouteController {
  constructor(private readonly routeService: RouteService) {}

  @Get()
  @ResponseMessage('获取路由列表成功')
  public async findAll(@Query() query: ListRoutesQueryDto) {
    return this.routeService.listRoutes({
      keyword: query.keyword,
      type: query.type,
      isEnabled: query.isEnabled,
      asTree: query.asTree === true || query.asTree === 'true'
    });
  }

  @Post()
  @AuditLog({
    module: 'route',
    action: 'create',
    description: '创建动态页面路由',
    targetType: 'route'
  })
  @ResponseMessage('页面路由创建成功')
  public async create(@Body() dto: CreateRouteDto) {
    const resolvedCategoryId = dto.categoryId
      ? String(dto.categoryId)
      : dto.meta?.categoryId
        ? String(dto.meta.categoryId)
        : null;

    return this.routeService.createRoute({
      path: dto.path,
      name: dto.name,
      component: dto.component,
      permissionCode: dto.permissionCode ?? null,
      meta: dto.meta as unknown as RouteMetaJson,
      nodeType: dto.nodeType ?? 'menu',
      parentId: dto.parentId ? String(dto.parentId) : null,
      categoryId: resolvedCategoryId,
      sortOrder: dto.sortOrder ?? 0,
      isEnabled: dto.isEnabled ?? true,
      grantRoleIds: dto.grantRoleIds ?? null
    });
  }

  @Put(':id')
  @AuditLog({
    module: 'route',
    action: 'update',
    description: '编辑动态页面路由',
    targetType: 'route'
  })
  @ResponseMessage('页面路由更新成功')
  public async update(
    @Param('id', new SnowflakeIdPipe('路由 ID')) id: EntityId,
    @Body() dto: UpdateRouteDto
  ) {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('请至少传入一项需更新的路由字段');
    }
    const updated = await this.routeService.updateRoute({
      id,
      ...dto,
      meta: dto.meta ? (dto.meta as unknown as RouteMetaJson) : undefined
    });
    if (!updated) throw AppError.notFound('路由不存在');
    return null;
  }

  @Patch(':id/status')
  @AuditLog({
    module: 'route',
    action: 'toggle_status',
    description: '切换动态路由启用状态',
    targetType: 'route'
  })
  public async toggleStatus(
    @Param('id', new SnowflakeIdPipe('路由 ID')) id: EntityId,
    @Body() dto: ToggleRouteStatusDto
  ) {
    const updated = await this.routeService.updateRoute({ id, isEnabled: dto.isEnabled });
    if (!updated) throw AppError.notFound('路由不存在');
    return withDynamicMessage(null, dto.isEnabled ? '已启用' : '已停用');
  }

  @Delete(':id')
  @AuditLog({
    module: 'route',
    action: 'delete',
    description: '删除动态页面路由',
    targetType: 'route'
  })
  @ResponseMessage('页面路由删除成功')
  public async remove(@Param('id', new SnowflakeIdPipe('路由 ID')) id: EntityId) {
    await this.routeService.deleteRoute({ id });
    return null;
  }
}

@Module({
  controllers: [RouteController],
  providers: [RouteService],
  exports: [RouteService]
})
export class RouteModule {}
