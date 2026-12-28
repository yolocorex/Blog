/**
 * @fileoverview 企业级数据字典主从管理与高频缓存模块（DictModule）
 * @description
 *   - 前台与后台组件通过 `/api/v1/dicts` 批量读取启用字典项，底层走 `CacheService.getOrSet`（Single-Flight 防击穿）；
 *   - 字典类型与明细项写操作在事务提交后精确失效对应 `dict:items:<code>` 缓存键。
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
  IsBoolean,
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
import { AuditLog, Public, ResponseMessage, Roles } from '../../common/decorators';
import { IsSnowflakeId } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { EntityId } from '../../common/types';
import { DictItemEntity, DictTypeEntity } from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { TransactionService } from '../../database/transaction.service';

export const DICT_CODE_REGEX = /^[a-z][a-z0-9_]{1,63}$/;
const DICT_CACHE_PREFIX = 'dict:items:';
const DICT_CACHE_TTL_SECONDS = 300;

export class BatchDictQueryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 512, { message: 'codes 参数不能为空' })
  codes!: string;
}

export class ListDictTypesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  isEnabled?: string | boolean | number;
}

export class CreateDictTypeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(DICT_CODE_REGEX, {
    message: '字典编码仅支持小写字母、数字和下划线，且以字母开头（2~64位）'
  })
  code!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  name!: string;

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

export class UpdateDictTypeDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(DICT_CODE_REGEX, {
    message: '字典编码仅支持小写字母、数字和下划线，且以字母开头（2~64位）'
  })
  code?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  name?: string;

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

export class ListDictItemsQueryDto {
  @IsOptional()
  dictTypeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  isEnabled?: string | boolean | number;
}

export class CreateDictItemDto {
  @Transform(({ value }) => String(value ?? '').trim())
  @IsSnowflakeId({ message: 'dictTypeId 格式不合法' })
  dictTypeId!: EntityId;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  label!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : String(value ?? '')))
  @IsString()
  @Length(1, 64)
  value!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(32)
  color?: string = 'default';

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean = false;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean = true;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number = 0;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remark?: string = '';
}

export class UpdateDictItemDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64)
  label?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : String(value ?? '')))
  @IsString()
  @Length(1, 64)
  value?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(32)
  color?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remark?: string;
}

@Injectable()
export class DictService {
  constructor(
    @InjectRepository(DictTypeEntity)
    private readonly dictTypeRepo: Repository<DictTypeEntity>,
    @InjectRepository(DictItemEntity)
    private readonly dictItemRepo: Repository<DictItemEntity>,
    private readonly transactionService: TransactionService,
    private readonly cacheService: CacheService
  ) {}

  private async invalidateDictCache(code?: string): Promise<void> {
    if (!code) return;
    await this.cacheService.del(`${DICT_CACHE_PREFIX}${code}`);
  }

  /** 读取单个启用字典项集合（Single-Flight 并发缓存保护） */
  public async getPublicDictItems(code: string) {
    const normalizedCode = String(code).trim();
    const cacheKey = `${DICT_CACHE_PREFIX}${normalizedCode}`;

    return this.cacheService.getOrSet(cacheKey, DICT_CACHE_TTL_SECONDS, async () => {
      const typeRow = await this.dictTypeRepo.findOne({
        where: { code: normalizedCode, isEnabled: true }
      });
      if (!typeRow) return [];

      const rows = await this.dictItemRepo.find({
        select: ['id', 'label', 'value', 'color', 'isDefault', 'sortOrder', 'remark'],
        where: { dictTypeId: String(typeRow.id), isEnabled: true },
        order: { sortOrder: 'ASC', id: 'ASC' }
      });
      return rows.map((row) => ({ ...row, id: String(row.id) }));
    });
  }

  /** 批量读取多组启用字典（上限 20 组，并行读取缓存） */
  public async getPublicDictBatch(codes: string[]) {
    const uniqueCodes = Array.from(
      new Set(
        codes
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 20)
      )
    );
    const entries = await Promise.all(
      uniqueCodes.map(async (code) => [code, await this.getPublicDictItems(code)] as const)
    );
    return Object.fromEntries(entries);
  }

  /** 后台查询字典类型列表并附带子项计数 */
  public async listDictTypes(query: ListDictTypesQueryDto = {}) {
    const { keyword, isEnabled } = query;
    const hasEnabled = isEnabled !== undefined && isEnabled !== '';
    const enabledVal = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;

    let where: FindOptionsWhere<DictTypeEntity> | FindOptionsWhere<DictTypeEntity>[] = {};
    if (keyword && keyword.trim()) {
      const kw = `%${keyword.trim()}%`;
      where = [
        { name: ILike(kw), ...(hasEnabled ? { isEnabled: enabledVal } : {}) },
        { code: ILike(kw), ...(hasEnabled ? { isEnabled: enabledVal } : {}) }
      ];
    } else if (hasEnabled) {
      where = { isEnabled: enabledVal };
    }

    const types = await this.dictTypeRepo.find({
      where,
      order: { sortOrder: 'ASC', id: 'ASC' }
    });
    if (types.length === 0) return [];

    const typeIds = types.map((t) => String(t.id));
    const items = await this.dictItemRepo.find({
      select: ['id', 'dictTypeId'],
      where: { dictTypeId: In(typeIds) }
    });
    const countMap = new Map<string, number>();
    for (const item of items) {
      const k = String(item.dictTypeId);
      countMap.set(k, (countMap.get(k) || 0) + 1);
    }

    return types.map((t) => ({
      ...t,
      id: String(t.id),
      itemCount: countMap.get(String(t.id)) || 0
    }));
  }

  public async createDictType(dto: CreateDictTypeDto) {
    const dup = await this.dictTypeRepo.findOne({ where: { code: dto.code } });
    if (dup) throw AppError.conflict('字典编码已存在');

    const entity = this.dictTypeRepo.create({
      code: dto.code,
      name: dto.name,
      description: dto.description ?? '',
      isBuiltin: false,
      isEnabled: dto.isEnabled ?? true,
      sortOrder: dto.sortOrder ?? 0
    });
    const saved = await this.dictTypeRepo.save(entity);
    return { ...saved, id: String(saved.id) };
  }

  public async updateDictType(id: EntityId, dto: UpdateDictTypeDto) {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('请至少传入一项需更新的字典类型字段');
    }
    const typeId = String(id);
    const existing = await this.dictTypeRepo.findOne({ where: { id: typeId } });
    if (!existing) throw AppError.notFound('字典类型不存在');

    if (existing.isBuiltin && dto.code !== undefined && dto.code !== existing.code) {
      throw AppError.conflict('系统内置字典编码不允许修改');
    }
    if (dto.code !== undefined && dto.code !== existing.code) {
      const dup = await this.dictTypeRepo.findOne({
        where: { code: dto.code, id: Not(typeId) }
      });
      if (dup) throw AppError.conflict('字典编码已存在');
    }

    const oldCode = existing.code;
    Object.assign(existing, {
      ...(dto.code !== undefined ? { code: dto.code } : {}),
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
    });

    const saved = await this.dictTypeRepo.save(existing);
    await this.invalidateDictCache(oldCode);
    if (saved.code !== oldCode) await this.invalidateDictCache(saved.code);
    return { ...saved, id: String(saved.id) };
  }

  public async deleteDictType(id: EntityId): Promise<boolean> {
    const typeId = String(id);
    let deletedCode = '';

    await this.transactionService.runInTransaction(async (manager) => {
      const typeRepo = manager.getRepository(DictTypeEntity);
      const itemRepo = manager.getRepository(DictItemEntity);

      const existing = await typeRepo.findOne({ where: { id: typeId } });
      if (!existing) throw AppError.notFound('字典类型不存在');
      if (existing.isBuiltin) throw AppError.conflict('系统内置字典不允许删除');
      deletedCode = existing.code;

      await itemRepo.delete({ dictTypeId: typeId });
      await typeRepo.delete({ id: typeId });
    });

    await this.invalidateDictCache(deletedCode);
    return true;
  }

  public async listDictItems(query: ListDictItemsQueryDto = {}) {
    const { dictTypeId, keyword, isEnabled } = query;
    const baseFilter: FindOptionsWhere<DictItemEntity> = {};
    if (dictTypeId && dictTypeId.trim()) {
      baseFilter.dictTypeId = String(dictTypeId).trim();
    }
    if (isEnabled !== undefined && isEnabled !== '') {
      baseFilter.isEnabled = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;
    }

    let where: FindOptionsWhere<DictItemEntity> | FindOptionsWhere<DictItemEntity>[] = baseFilter;
    if (keyword && keyword.trim()) {
      const kw = `%${keyword.trim()}%`;
      where = [
        { ...baseFilter, label: ILike(kw) },
        { ...baseFilter, value: ILike(kw) }
      ];
    }

    const rows = await this.dictItemRepo.find({
      where,
      order: { sortOrder: 'ASC', id: 'ASC' }
    });
    return rows.map((row) => ({
      ...row,
      id: String(row.id),
      dictTypeId: String(row.dictTypeId)
    }));
  }

  public async createDictItem(dto: CreateDictItemDto) {
    const typeId = String(dto.dictTypeId);
    const parent = await this.dictTypeRepo.findOne({ where: { id: typeId } });
    if (!parent) throw AppError.notFound('所属字典类型不存在');

    const dup = await this.dictItemRepo.findOne({
      where: { dictTypeId: typeId, value: String(dto.value) }
    });
    if (dup) throw AppError.conflict('该字典下已存在相同的存储值');

    const created = await this.transactionService.runInTransaction(async (manager) => {
      const itemRepo = manager.getRepository(DictItemEntity);
      if (dto.isDefault) {
        await itemRepo.update({ dictTypeId: typeId }, { isDefault: false });
      }
      const entity = itemRepo.create({
        dictTypeId: typeId,
        label: dto.label,
        value: String(dto.value),
        color: dto.color ?? 'default',
        isDefault: dto.isDefault ?? false,
        isBuiltin: false,
        isEnabled: dto.isEnabled ?? true,
        sortOrder: dto.sortOrder ?? 0,
        remark: dto.remark ?? ''
      });
      const saved = await itemRepo.save(entity);
      return { ...saved, id: String(saved.id), dictTypeId: String(saved.dictTypeId) };
    });

    await this.invalidateDictCache(parent.code);
    return created;
  }

  public async updateDictItem(id: EntityId, dto: UpdateDictItemDto) {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('请至少传入一项需更新的字典项字段');
    }
    const itemId = String(id);
    const existing = await this.dictItemRepo.findOne({ where: { id: itemId } });
    if (!existing) throw AppError.notFound('字典项不存在');

    const parent = await this.dictTypeRepo.findOne({
      where: { id: String(existing.dictTypeId) }
    });
    if (existing.isBuiltin && dto.value !== undefined && String(dto.value) !== existing.value) {
      throw AppError.conflict('系统内置字典项不允许修改存储值');
    }

    if (dto.value !== undefined && String(dto.value) !== existing.value) {
      const dup = await this.dictItemRepo.findOne({
        where: {
          dictTypeId: String(existing.dictTypeId),
          value: String(dto.value),
          id: Not(itemId)
        }
      });
      if (dup) throw AppError.conflict('该字典下已存在相同的存储值');
    }

    const updated = await this.transactionService.runInTransaction(async (manager) => {
      const itemRepo = manager.getRepository(DictItemEntity);
      if (dto.isDefault) {
        await itemRepo.update({ dictTypeId: String(existing.dictTypeId) }, { isDefault: false });
      }
      Object.assign(existing, {
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.value !== undefined ? { value: String(dto.value) } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.remark !== undefined ? { remark: dto.remark } : {})
      });
      const saved = await itemRepo.save(existing);
      return { ...saved, id: String(saved.id), dictTypeId: String(saved.dictTypeId) };
    });

    if (parent) await this.invalidateDictCache(parent.code);
    return updated;
  }

  public async deleteDictItem(id: EntityId): Promise<boolean> {
    const itemId = String(id);
    const existing = await this.dictItemRepo.findOne({ where: { id: itemId } });
    if (!existing) throw AppError.notFound('字典项不存在');
    if (existing.isBuiltin) throw AppError.conflict('系统内置字典项不允许删除');

    const parent = await this.dictTypeRepo.findOne({
      where: { id: String(existing.dictTypeId) }
    });
    await this.dictItemRepo.delete({ id: itemId });
    if (parent) await this.invalidateDictCache(parent.code);
    return true;
  }
}

@Controller()
export class DictController {
  constructor(private readonly dictService: DictService) {}

  @Public()
  @Get('dicts')
  @ResponseMessage('批量获取字典成功')
  public async getBatch(@Query() query: BatchDictQueryDto) {
    const codes = String(query.codes || '').split(',');
    return this.dictService.getPublicDictBatch(codes);
  }

  @Public()
  @Get('dicts/:code')
  @ResponseMessage('获取字典成功')
  public async getByCode(@Param('code') code: string) {
    return this.dictService.getPublicDictItems(code);
  }

  @Get('admin/dict-types')
  @Roles('super_admin')
  @ResponseMessage('获取字典类型成功')
  public async findTypes(@Query() query: ListDictTypesQueryDto) {
    return this.dictService.listDictTypes(query);
  }

  @Post('admin/dict-types')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'create_type',
    description: '新增字典类型',
    targetType: 'dict_type'
  })
  @ResponseMessage('字典类型创建成功')
  public async createType(@Body() dto: CreateDictTypeDto) {
    return this.dictService.createDictType(dto);
  }

  @Put('admin/dict-types/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'update_type',
    description: '更新字典类型',
    targetType: 'dict_type'
  })
  @ResponseMessage('字典类型更新成功')
  public async updateType(
    @Param('id', new SnowflakeIdPipe('字典类型 ID')) id: EntityId,
    @Body() dto: UpdateDictTypeDto
  ) {
    return this.dictService.updateDictType(id, dto);
  }

  @Delete('admin/dict-types/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'delete_type',
    description: '删除字典类型',
    targetType: 'dict_type'
  })
  @ResponseMessage('字典类型删除成功')
  public async removeType(@Param('id', new SnowflakeIdPipe('字典类型 ID')) id: EntityId) {
    await this.dictService.deleteDictType(id);
    return null;
  }

  @Get('admin/dict-items')
  @Roles('super_admin')
  @ResponseMessage('获取字典项成功')
  public async findItems(@Query() query: ListDictItemsQueryDto) {
    return this.dictService.listDictItems(query);
  }

  @Post('admin/dict-items')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'create_item',
    description: '新增字典项',
    targetType: 'dict_item'
  })
  @ResponseMessage('字典项创建成功')
  public async createItem(@Body() dto: CreateDictItemDto) {
    return this.dictService.createDictItem(dto);
  }

  @Put('admin/dict-items/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'update_item',
    description: '更新字典项',
    targetType: 'dict_item'
  })
  @ResponseMessage('字典项更新成功')
  public async updateItem(
    @Param('id', new SnowflakeIdPipe('字典项 ID')) id: EntityId,
    @Body() dto: UpdateDictItemDto
  ) {
    return this.dictService.updateDictItem(id, dto);
  }

  @Delete('admin/dict-items/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'dict',
    action: 'delete_item',
    description: '删除字典项',
    targetType: 'dict_item'
  })
  @ResponseMessage('字典项删除成功')
  public async removeItem(@Param('id', new SnowflakeIdPipe('字典项 ID')) id: EntityId) {
    await this.dictService.deleteDictItem(id);
    return null;
  }
}

@Module({
  controllers: [DictController],
  providers: [DictService],
  exports: [DictService]
})
export class DictModule {}
