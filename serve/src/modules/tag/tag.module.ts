/**
 * @fileoverview 文章标签管理模块（TagModule）
 * @description
 *   - 公开读取分页标签列表与按分类聚合已发布文章标签计数（PostgreSQL `GROUP BY` 聚合 + `toSafeInt` 归一化）；
 *   - 写操作权限分级：超级管理员（`role=1`）全权（且新建标签自动标为系统内置 `isBuiltin=true`）；
 *     普通管理员（`role=2`）仅允许修改/删除非内置且尚未被任何文章引用的标签；
 *   - 删除标签在 `TransactionService.runInTransaction` 事务内显式清理 `article_tags` 逻辑关联（ADR-003）。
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
import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { In, type Repository } from 'typeorm';
import {
  AuditLog,
  CurrentUser,
  MinRoleLevel,
  Public,
  ResponseMessage
} from '../../common/decorators';
import { BatchIdsDto, PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { yyyymmddToDate } from '../../common/utils/file.util';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { toSafeInt } from '../../common/utils/with-timeout.util';
import { ArticleTagEntity, TagEntity } from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';

const DATE_RANGE_REGEX = /^$|^\d{8}(,\d{8})?$|^,\d{8}$|^\d{8},$/;

export class CreateOrUpdateTagDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64, { message: '标签名长度需在 1~64 字符之间' })
  name!: string;
}

export class GetTagsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @Matches(DATE_RANGE_REGEX, { message: 'createDate 格式必须为 YYYYMMDD,YYYYMMDD' })
  createDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsIn([0, 1])
  isBuiltin?: number;
}

@Injectable()
export class TagService {
  constructor(
    @InjectRepository(TagEntity)
    private readonly tagRepo: Repository<TagEntity>,
    @InjectRepository(ArticleTagEntity)
    private readonly articleTagRepo: Repository<ArticleTagEntity>,
    private readonly transactionService: TransactionService
  ) {}

  /** 按标签名查询单条标签 */
  public async getTagByName(name: string): Promise<TagEntity | null> {
    return this.tagRepo.findOne({ where: { name } });
  }

  /** 创建标签（超管创建标记为内置标签） */
  public async createTag(name: string, roleLevel: number): Promise<TagEntity> {
    const dup = await this.getTagByName(name);
    if (dup) throw AppError.conflict('标签名已存在');

    const entity = this.tagRepo.create({
      name,
      isBuiltin: roleLevel === 1
    });
    const saved = await this.tagRepo.save(entity);
    return Object.assign(saved, { id: String(saved.id) });
  }

  /** 分页检索标签列表（支持 PostgreSQL `ILIKE` 模糊匹配与日期区间） */
  public async findAllTags(query: GetTagsQueryDto) {
    const pagination = parsePagination({
      pageNum: query.pageNum,
      pageSize: query.pageSize
    });

    const qb = this.tagRepo
      .createQueryBuilder('tag')
      .select(['tag.id', 'tag.name', 'tag.isBuiltin', 'tag.createdAt']);

    if (query.name && query.name.trim()) {
      qb.andWhere('tag.name ILIKE :kw', { kw: buildContainsLikePattern(query.name) });
    }
    if (query.isBuiltin !== undefined) {
      qb.andWhere('tag.is_builtin = :isBuiltin', { isBuiltin: Number(query.isBuiltin) === 1 });
    }
    if (query.createDate && query.createDate.trim()) {
      const [start, end] = query.createDate.split(',');
      if (start?.trim()) {
        qb.andWhere('tag.created_at >= :startDt', { startDt: yyyymmddToDate(start.trim(), false) });
      }
      if (end?.trim()) {
        qb.andWhere('tag.created_at <= :endDt', { endDt: yyyymmddToDate(end.trim(), true) });
      }
    }

    qb.orderBy('tag.createdAt', 'DESC')
      .addOrderBy('tag.id', 'DESC')
      .skip(pagination.offset)
      .take(pagination.limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      total,
      list: rows.map((r) => ({
        id: String(r.id),
        name: r.name,
        isBuiltin: r.isBuiltin,
        createdAt: r.createdAt
      })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /** 查询指定分类下所有已发布文章（`status=1`）关联的标签及文章计数 */
  public async findTagsByCategoryId(
    categoryId: EntityId
  ): Promise<Array<{ id: EntityId; name: string; articleCount: number }>> {
    const rawRows = await this.tagRepo
      .createQueryBuilder('tag')
      .innerJoin('article_tags', 'at', 'at.tag_id = tag.id')
      .innerJoin(
        'articles',
        'art',
        'art.id = at.article_id AND art.status = 1 AND art.category_id = :cid',
        {
          cid: String(categoryId)
        }
      )
      .select('tag.id', 'id')
      .addSelect('tag.name', 'name')
      .addSelect('COUNT(art.id)', 'articleCount')
      .groupBy('tag.id')
      .addGroupBy('tag.name')
      .getRawMany<{ id: string; name: string; articleCount: string }>();

    return rawRows.map((row) => ({
      id: String(row.id),
      name: row.name,
      articleCount: toSafeInt(row.articleCount)
    }));
  }

  /**
   * 校验当前操作者是否有权修改或删除目标标签集合
   *
   * @throws {AppError} `40300` 非管理员或普管触碰内置标签 | `40900` 普管触碰已被文章引用的标签
   */
  public async assertTagWritePermission(
    operator: AuthUserClaims,
    targetIds: readonly EntityId[]
  ): Promise<void> {
    if (operator.role === 1 || operator.roleCode === 'super_admin') {
      return;
    }
    if (operator.role !== 2) {
      throw AppError.forbidden();
    }

    const ids = targetIds.map(String);
    const [builtinHit, usageCount] = await Promise.all([
      this.tagRepo.findOne({
        select: ['id'],
        where: { id: In(ids), isBuiltin: true }
      }),
      this.articleTagRepo.count({
        where: { tagId: In(ids) }
      })
    ]);

    if (builtinHit) {
      throw AppError.forbidden('内置标签仅超级管理员可操作');
    }
    if (usageCount > 0) {
      throw AppError.conflict('标签已被使用，无法修改或删除');
    }
  }

  /** 修改标签名称 */
  public async updateTag(id: EntityId, name: string, operator: AuthUserClaims): Promise<boolean> {
    const tagId = String(id);
    await this.assertTagWritePermission(operator, [tagId]);

    const dup = await this.getTagByName(name);
    if (dup && String(dup.id) !== tagId) {
      throw AppError.conflict('标签名已存在');
    }

    const res = await this.tagRepo.update({ id: tagId }, { name });
    return (res.affected ?? 0) > 0;
  }

  /** 在同一事务内删除标签并清理 `article_tags` 关联 */
  public async removeTags(ids: readonly EntityId[], operator: AuthUserClaims): Promise<boolean> {
    const normalizedIds = Array.from(new Set(ids.map(String)));
    await this.assertTagWritePermission(operator, normalizedIds);

    return this.transactionService.runInTransaction(async (manager) => {
      await manager.getRepository(ArticleTagEntity).delete({ tagId: In(normalizedIds) });
      const res = await manager.getRepository(TagEntity).delete({ id: In(normalizedIds) });
      return (res.affected ?? 0) > 0;
    });
  }
}

@Controller('tags')
export class TagController {
  constructor(private readonly tagService: TagService) {}

  @Public()
  @Get()
  public async findAll(@Query() query: GetTagsQueryDto) {
    return this.tagService.findAllTags(query);
  }

  @Post()
  @MinRoleLevel(2)
  @AuditLog({
    module: 'tag',
    action: 'create',
    description: '创建文章标签',
    targetType: 'tag'
  })
  @ResponseMessage('操作成功')
  public async create(@Body() dto: CreateOrUpdateTagDto, @CurrentUser() user: AuthUserClaims) {
    const created = await this.tagService.createTag(dto.name, user.role);
    return { id: String(created.id) };
  }

  @Post('batch-delete')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'tag',
    action: 'batch_delete',
    description: '批量删除文章标签',
    targetType: 'tag'
  })
  @ResponseMessage('删除成功')
  public async removeBatch(@Body() dto: BatchIdsDto, @CurrentUser() user: AuthUserClaims) {
    const ok = await this.tagService.removeTags(dto.ids, user);
    if (!ok) throw AppError.notFound('标签不存在');
    return null;
  }

  @Put(':id')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'tag',
    action: 'update',
    description: '更新文章标签',
    targetType: 'tag'
  })
  @ResponseMessage('修改成功')
  public async update(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @Body() dto: CreateOrUpdateTagDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    const ok = await this.tagService.updateTag(id, dto.name, user);
    if (!ok) throw AppError.notFound('标签不存在');
    return null;
  }

  @Delete(':id')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'tag',
    action: 'delete',
    description: '删除单条文章标签',
    targetType: 'tag'
  })
  @ResponseMessage('删除成功')
  public async removeById(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    const ok = await this.tagService.removeTags([id], user);
    if (!ok) throw AppError.notFound('标签不存在');
    return null;
  }
}

@Module({
  controllers: [TagController],
  providers: [TagService],
  exports: [TagService]
})
export class TagModule {}
