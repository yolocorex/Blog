/**
 * @fileoverview 企业级 RBAC 角色与路由权限分配模块（RoleModule）
 * @description
 *   安全与数据一致性保障：
 *   1. 系统内置角色（`super_admin` / `admin` / `user` / `guest`）禁止删除、禁止修改编码与等级、禁止停用超管；
 *   2. 防锁死保护：保存 `super_admin` 路由授权时强制校验必须保留 `admin:roles` 与 `admin:routes` 核心权限；
 *   3. 跨表操作（删除角色清理 `role_routes`、全量替换角色授权）统一包裹在 `TransactionService` 中并在提交后清理角色权限缓存。
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Put,
  Query
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min
} from 'class-validator';
import { ILike, In, Not, type FindOptionsWhere, type Repository } from 'typeorm';
import { AuditLog, ResponseMessage, Roles } from '../../common/decorators';
import { IsSnowflakeId } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { EntityId } from '../../common/types';
import { RoleEntity, RoleRouteEntity, RouteEntity, UserEntity } from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { TransactionService } from '../../database/transaction.service';

export const ROLE_CODE_REGEX = /^[a-z][a-z0-9_]{1,31}$/;
export const ROLE_PERM_CACHE_PREFIX = 'rbac:role_perms:';

export class ListRolesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  isEnabled?: string | boolean | number;
}

export class CreateRoleDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(ROLE_CODE_REGEX, {
    message: '角色编码仅支持小写字母、数字和下划线，且以字母开头（2~32位）'
  })
  code!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64, { message: '角色名称长度需在 1~64 字符之间' })
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  level!: number;

  @IsOptional()
  @IsIn(['ALL', 'SELF'])
  dataScope?: 'ALL' | 'SELF' = 'SELF';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string = '';

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean = true;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number = 10;
}

export class UpdateRoleDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(ROLE_CODE_REGEX, {
    message: '角色编码仅支持小写字母、数字和下划线，且以字母开头（2~32位）'
  })
  code?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  level?: number;

  @IsOptional()
  @IsIn(['ALL', 'SELF'])
  dataScope?: 'ALL' | 'SELF';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;
}

export class ReplaceRoleRoutesDto {
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item: unknown) => String(item).trim()) : value
  )
  @IsArray({ message: 'routeIds 必须是数组' })
  @ArrayMaxSize(500, { message: '单角色最多绑定 500 个路由节点' })
  @IsSnowflakeId({ each: true, message: 'routeIds 中包含非法的雪花 ID' })
  routeIds!: EntityId[];
}

@Injectable()
export class RoleService {
  constructor(
    @InjectRepository(RoleEntity)
    private readonly roleRepo: Repository<RoleEntity>,
    @InjectRepository(RoleRouteEntity)
    private readonly roleRouteRepo: Repository<RoleRouteEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly transactionService: TransactionService,
    private readonly cacheService: CacheService
  ) {}

  /**
   * 查询角色列表并批量聚合每个角色绑定的活跃用户数与路由授权数（零 N+1 查询）
   */
  public async listRoles(query: ListRolesQueryDto = {}) {
    const { keyword, isEnabled } = query;
    const hasEnabled = isEnabled !== undefined && isEnabled !== '';
    const enabledVal = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;

    let where: FindOptionsWhere<RoleEntity> | FindOptionsWhere<RoleEntity>[] = {};
    if (keyword && keyword.trim()) {
      const kw = `%${keyword.trim()}%`;
      where = [
        { name: ILike(kw), ...(hasEnabled ? { isEnabled: enabledVal } : {}) },
        { code: ILike(kw), ...(hasEnabled ? { isEnabled: enabledVal } : {}) }
      ];
    } else if (hasEnabled) {
      where = { isEnabled: enabledVal };
    }

    const roles = await this.roleRepo.find({
      where,
      order: { sortOrder: 'ASC', level: 'ASC', id: 'ASC' }
    });
    if (roles.length === 0) return [];

    const roleIds = roles.map((r) => String(r.id));
    const [routeLinks, users] = await Promise.all([
      this.roleRouteRepo.find({
        select: ['roleId', 'routeId'],
        where: { roleId: In(roleIds) }
      }),
      this.userRepo.find({
        select: ['id', 'roleId'],
        where: { roleId: In(roleIds) }
      })
    ]);

    const routeCountMap = new Map<string, number>();
    for (const link of routeLinks) {
      const k = String(link.roleId);
      routeCountMap.set(k, (routeCountMap.get(k) || 0) + 1);
    }

    const userCountMap = new Map<string, number>();
    for (const u of users) {
      const k = String(u.roleId);
      userCountMap.set(k, (userCountMap.get(k) || 0) + 1);
    }

    return roles.map((role) => ({
      ...role,
      id: String(role.id),
      routeCount: routeCountMap.get(String(role.id)) || 0,
      userCount: userCountMap.get(String(role.id)) || 0
    }));
  }

  /** 查询所有启用角色下拉选项 */
  public async listRoleOptions() {
    const rows = await this.roleRepo.find({
      select: ['id', 'code', 'name', 'level', 'dataScope', 'isBuiltin'],
      where: { isEnabled: true },
      order: { sortOrder: 'ASC', level: 'ASC', id: 'ASC' }
    });
    return rows.map((row) => ({ ...row, id: String(row.id) }));
  }

  /** 按雪花 ID 或角色编码查询单个角色 */
  public async getRole(params: { id?: EntityId; code?: string }): Promise<RoleEntity | null> {
    const where: FindOptionsWhere<RoleEntity> = {};
    if (params.id) where.id = String(params.id);
    if (params.code) where.code = String(params.code);
    const row = await this.roleRepo.findOne({ where });
    return row ? Object.assign(row, { id: String(row.id) }) : null;
  }

  /** 新增自定义角色 */
  public async createRole(dto: CreateRoleDto): Promise<RoleEntity> {
    const conflict = await this.roleRepo.findOne({
      where: [{ code: dto.code }, { level: dto.level }]
    });
    if (conflict) {
      if (conflict.code === dto.code) throw AppError.conflict('角色编码已存在');
      throw AppError.conflict('角色权限等级已被占用');
    }

    const entity = this.roleRepo.create({
      code: dto.code,
      name: dto.name,
      level: dto.level,
      dataScope: dto.dataScope ?? 'SELF',
      description: dto.description ?? '',
      isBuiltin: false,
      isEnabled: dto.isEnabled ?? true,
      sortOrder: dto.sortOrder ?? 0
    });
    const saved = await this.roleRepo.save(entity);
    return Object.assign(saved, { id: String(saved.id) });
  }

  /** 编辑角色（保护内置角色核心字段） */
  public async updateRole(id: EntityId, dto: UpdateRoleDto): Promise<RoleEntity> {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('请至少传入一项需更新的角色字段');
    }

    const roleId = String(id);
    const existing = await this.roleRepo.findOne({ where: { id: roleId } });
    if (!existing) throw AppError.notFound('角色不存在');

    if (existing.isBuiltin) {
      if (dto.code !== undefined && dto.code !== existing.code) {
        throw AppError.conflict('系统内置角色不允许修改编码');
      }
      if (dto.level !== undefined && Number(dto.level) !== Number(existing.level)) {
        throw AppError.conflict('系统内置角色不允许修改等级');
      }
      if (existing.code === 'super_admin' && dto.isEnabled === false) {
        throw AppError.conflict('不能停用超级管理员角色');
      }
    }

    if (dto.code !== undefined && dto.code !== existing.code) {
      const dupCode = await this.roleRepo.findOne({
        where: { code: dto.code, id: Not(roleId) }
      });
      if (dupCode) throw AppError.conflict('角色编码已存在');
    }
    if (dto.level !== undefined && Number(dto.level) !== Number(existing.level)) {
      const dupLevel = await this.roleRepo.findOne({
        where: { level: dto.level, id: Not(roleId) }
      });
      if (dupLevel) throw AppError.conflict('角色权限等级已被占用');
    }

    Object.assign(existing, {
      ...(dto.code !== undefined ? { code: dto.code } : {}),
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.dataScope !== undefined ? { dataScope: dto.dataScope } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
    });

    const saved = await this.roleRepo.save(existing);
    await this.cacheService.del(`${ROLE_PERM_CACHE_PREFIX}${roleId}`);
    return Object.assign(saved, { id: String(saved.id) });
  }

  /** 在事务内删除自定义角色并级联清理 `role_routes` */
  public async deleteRole(id: EntityId): Promise<boolean> {
    const roleId = String(id);
    await this.transactionService.runInTransaction(async (manager) => {
      const roleRepo = manager.getRepository(RoleEntity);
      const userRepo = manager.getRepository(UserEntity);
      const roleRouteRepo = manager.getRepository(RoleRouteEntity);

      const existing = await roleRepo.findOne({ where: { id: roleId } });
      if (!existing) throw AppError.notFound('角色不存在');
      if (existing.isBuiltin) throw AppError.conflict('系统内置角色不允许删除');

      const boundUserCount = await userRepo.count({
        where: { roleId },
        withDeleted: true
      });
      if (boundUserCount > 0) {
        throw AppError.conflict(`该角色下仍绑定 ${boundUserCount} 名用户，无法删除`);
      }

      await roleRouteRepo.delete({ roleId });
      await roleRepo.delete({ id: roleId });
    });

    await this.cacheService.del(`${ROLE_PERM_CACHE_PREFIX}${roleId}`);
    return true;
  }

  /** 查询指定角色已授权的路由雪花 ID 数组 */
  public async getRoleRouteIds(roleId: EntityId): Promise<EntityId[]> {
    const rid = String(roleId);
    const existing = await this.roleRepo.findOne({ where: { id: rid } });
    if (!existing) throw AppError.notFound('角色不存在');

    const rows = await this.roleRouteRepo.find({
      select: ['routeId'],
      where: { roleId: rid }
    });
    return rows.map((row) => String(row.routeId));
  }

  /** 在事务内全量替换角色菜单/路由权限，并在提交后失效角色权限码缓存 */
  public async replaceRoleRoutes(roleId: EntityId, routeIds: EntityId[]): Promise<EntityId[]> {
    const normalizedRoleId = String(roleId);
    const uniqueRouteIds = Array.from(new Set((routeIds || []).map(String)));

    const savedIds = await this.transactionService.runInTransaction(async (manager) => {
      const roleRepo = manager.getRepository(RoleEntity);
      const routeRepo = manager.getRepository(RouteEntity);
      const roleRouteRepo = manager.getRepository(RoleRouteEntity);

      const existing = await roleRepo.findOne({ where: { id: normalizedRoleId } });
      if (!existing) throw AppError.notFound('角色不存在');

      if (uniqueRouteIds.length > 0) {
        const validRoutes = await routeRepo.find({
          select: ['id', 'permissionCode'],
          where: { id: In(uniqueRouteIds) }
        });
        if (validRoutes.length !== uniqueRouteIds.length) {
          throw AppError.badRequest('包含不存在的路由 ID');
        }

        if (existing.code === 'super_admin') {
          const codes = new Set(validRoutes.map((r) => r.permissionCode));
          if (!codes.has('admin:roles') || !codes.has('admin:routes')) {
            throw AppError.conflict('超级管理员必须保留「角色权限」与「菜单路由」菜单权限');
          }
        }
      } else if (existing.code === 'super_admin') {
        throw AppError.conflict('不能清空超级管理员的全部菜单权限');
      }

      await roleRouteRepo.delete({ roleId: normalizedRoleId });

      if (uniqueRouteIds.length > 0) {
        await roleRouteRepo
          .createQueryBuilder()
          .insert()
          .into(RoleRouteEntity)
          .values(uniqueRouteIds.map((routeId) => ({ roleId: normalizedRoleId, routeId })))
          .orIgnore()
          .execute();
      }

      return uniqueRouteIds;
    });

    await this.cacheService.del(`${ROLE_PERM_CACHE_PREFIX}${normalizedRoleId}`);
    return savedIds;
  }
}

@Controller('admin/roles')
@Roles('super_admin')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get()
  @ResponseMessage('获取角色列表成功')
  public async findAll(@Query() query: ListRolesQueryDto) {
    return this.roleService.listRoles(query);
  }

  @Get('options')
  @ResponseMessage('获取角色选项成功')
  public async options() {
    return this.roleService.listRoleOptions();
  }

  @Get(':id')
  public async findById(@Param('id', new SnowflakeIdPipe('角色 ID')) id: EntityId) {
    const role = await this.roleService.getRole({ id });
    if (!role) throw AppError.notFound('角色不存在');
    return role;
  }

  @Post()
  @AuditLog({
    module: 'role',
    action: 'create',
    description: '新增自定义角色',
    targetType: 'role'
  })
  @ResponseMessage('角色创建成功')
  public async create(@Body() dto: CreateRoleDto) {
    return this.roleService.createRole(dto);
  }

  @Put(':id')
  @AuditLog({
    module: 'role',
    action: 'update',
    description: '更新角色信息',
    targetType: 'role'
  })
  @ResponseMessage('角色更新成功')
  public async update(
    @Param('id', new SnowflakeIdPipe('角色 ID')) id: EntityId,
    @Body() dto: UpdateRoleDto
  ) {
    return this.roleService.updateRole(id, dto);
  }

  @Delete(':id')
  @AuditLog({
    module: 'role',
    action: 'delete',
    description: '删除自定义角色',
    targetType: 'role'
  })
  @ResponseMessage('角色删除成功')
  public async remove(@Param('id', new SnowflakeIdPipe('角色 ID')) id: EntityId) {
    await this.roleService.deleteRole(id);
    return null;
  }

  @Get(':id/routes')
  @ResponseMessage('获取角色权限路由成功')
  public async getRoutes(@Param('id', new SnowflakeIdPipe('角色 ID')) id: EntityId) {
    const routeIds = await this.roleService.getRoleRouteIds(id);
    return { roleId: String(id), routeIds };
  }

  @Put(':id/routes')
  @AuditLog({
    module: 'role',
    action: 'assign_routes',
    description: '配置角色菜单路由权限',
    targetType: 'role'
  })
  @ResponseMessage('角色权限已保存并即时生效')
  public async updateRoutes(
    @Param('id', new SnowflakeIdPipe('角色 ID')) id: EntityId,
    @Body() dto: ReplaceRoleRoutesDto
  ) {
    const routeIds = await this.roleService.replaceRoleRoutes(id, dto.routeIds);
    return { roleId: String(id), routeIds };
  }
}

@Module({
  controllers: [RoleController],
  providers: [RoleService],
  exports: [RoleService]
})
export class RoleModule {}
