/**
 * @fileoverview 文章分类管理模块（CategoryModule — 事务强联动动态菜单路由）
 * @description
 *   遵循跨端核心契约第 6 条与 ADR-003：
 *   - 新增、修改或删除分类时，在同一 PostgreSQL 事务内同步维护 `routes` 表的 `category_id` 分类路由节点；
 *   - 删除分类时，在同一事务内先将关联文章的 `category_id` 置为 `NULL` 再删除分类与关联路由，零孤儿脏数据。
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
import { IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { In, Not, type FindOptionsWhere, type Repository } from 'typeorm';
import { AuditLog, MinRoleLevel, Public, ResponseMessage } from '../../common/decorators';
import { BatchIdsDto, PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { EntityId } from '../../common/types';
import { yyyymmddToDate } from '../../common/utils/file.util';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { ArticleEntity, CategoryEntity } from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { RouteModule, RouteService } from '../route/route.module';
import { TagModule, TagService } from '../tag/tag.module';

const DATE_RANGE_REGEX = /^$|^\d{8}(,\d{8})?$|^,\d{8}$|^\d{8},$/;

/**
 * 将分类 `slug`（如 `cloud-ops`）转换为小驼峰前端路由名称（如 `cloudOps`）
 */
export function slugToRouteName(slug: string): string {
  return String(slug)
    .replace(/[_-](\w)/g, (_, letter: string) => letter.toUpperCase())
    .replace(/^./, (match) => match.toLowerCase());
}

export class CreateOrUpdateCategoryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64, { message: '分类名长度需在 1~64 字符之间' })
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 64, { message: '路由标识长度需在 1~64 字符之间' })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  icon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;
}

export class GetCategoriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @Matches(DATE_RANGE_REGEX, { message: 'createDate 格式必须为 YYYYMMDD,YYYYMMDD' })
  createDate?: string;
}

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepo: Repository<CategoryEntity>,
    private readonly routeService: RouteService,
    private readonly transactionService: TransactionService
  ) {}

  /** 按条件查询分类（支持排除自身 ID 校验唯一性） */
  public async getCategoryInfo(
    params: { id?: EntityId; name?: string; slug?: string },
    matchTargetId = true
  ): Promise<CategoryEntity | null> {
    const where: FindOptionsWhere<CategoryEntity> = {};
    if (params.id) {
      where.id = matchTargetId ? String(params.id) : Not(String(params.id));
    }
    if (params.name) where.name = params.name;
    if (params.slug) where.slug = params.slug;
    return this.categoryRepo.findOne({ where });
  }

  /** 分页查询分类列表（按 `sortOrder ASC, createdAt DESC, id DESC` 稳定排序） */
  public async findCategories(query: GetCategoriesQueryDto) {
    const pagination = parsePagination({
      pageNum: query.pageNum,
      pageSize: query.pageSize
    });

    const qb = this.categoryRepo
      .createQueryBuilder('cat')
      .select([
        'cat.id',
        'cat.name',
        'cat.slug',
        'cat.icon',
        'cat.description',
        'cat.sortOrder',
        'cat.createdAt'
      ]);

    if (query.name && query.name.trim()) {
      qb.andWhere('cat.name ILIKE :kw', { kw: buildContainsLikePattern(query.name) });
    }
    if (query.createDate && query.createDate.trim()) {
      const [start, end] = query.createDate.split(',');
      if (start?.trim()) {
        qb.andWhere('cat.created_at >= :startDt', { startDt: yyyymmddToDate(start.trim(), false) });
      }
      if (end?.trim()) {
        qb.andWhere('cat.created_at <= :endDt', { endDt: yyyymmddToDate(end.trim(), true) });
      }
    }

    qb.orderBy('cat.sortOrder', 'ASC')
      .addOrderBy('cat.createdAt', 'DESC')
      .addOrderBy('cat.id', 'DESC')
      .skip(pagination.offset)
      .take(pagination.limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      total,
      list: rows.map((r) => ({ ...r, id: String(r.id) })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /** 创建分类并在同一事务内注册对应的前台动态路由 */
  public async createCategoryWithRoute(dto: CreateOrUpdateCategoryDto): Promise<EntityId> {
    const [dupName, dupSlug] = await Promise.all([
      this.getCategoryInfo({ name: dto.name }),
      this.getCategoryInfo({ slug: dto.slug })
    ]);
    if (dupName) throw AppError.conflict('分类名已存在');
    if (dupSlug) throw AppError.conflict('分类路由标识已存在');

    const icon = dto.icon || dto.slug;
    const sortOrder = dto.sortOrder ?? 0;

    return this.transactionService.runInTransaction(async (manager) => {
      const catRepo = manager.getRepository(CategoryEntity);
      const created = catRepo.create({
        name: dto.name,
        slug: dto.slug,
        icon,
        description: dto.description ?? '',
        sortOrder
      });
      const saved = await catRepo.save(created);
      const categoryId = String(saved.id);

      await this.routeService.createRoute(
        {
          path: dto.slug,
          name: slugToRouteName(dto.slug),
          component: 'ArticleExplorer',
          categoryId,
          sortOrder,
          meta: {
            title: dto.name,
            type: 'category',
            categoryId,
            icon: `icon-${icon}`
          }
        },
        manager
      );

      return categoryId;
    });
  }

  /** 更新分类并在同一事务内同步修改动态路由 `routes.category_id` 节点 */
  public async updateCategoryWithRoute(
    id: EntityId,
    dto: CreateOrUpdateCategoryDto
  ): Promise<void> {
    const categoryId = String(id);
    const icon = dto.icon || dto.slug;

    await this.transactionService.runInTransaction(async (manager) => {
      const catRepo = manager.getRepository(CategoryEntity);
      const [dupName, dupSlug] = await Promise.all([
        catRepo.findOne({ where: { name: dto.name, id: Not(categoryId) } }),
        catRepo.findOne({ where: { slug: dto.slug, id: Not(categoryId) } })
      ]);
      if (dupName) throw AppError.conflict('分类名已存在');
      if (dupSlug) throw AppError.conflict('分类路由标识已存在');

      const patch: Partial<CategoryEntity> = {
        name: dto.name,
        slug: dto.slug,
        icon,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
      };

      const res = await catRepo.update({ id: categoryId }, patch);
      if ((res.affected ?? 0) === 0) {
        throw AppError.notFound('文章分类不存在');
      }

      const routeUpdated = await this.routeService.updateRoute(
        {
          categoryId,
          path: dto.slug,
          name: slugToRouteName(dto.slug),
          sortOrder: dto.sortOrder,
          meta: {
            title: dto.name,
            type: 'category',
            categoryId,
            icon: `icon-${icon}`
          }
        },
        manager
      );
      if (!routeUpdated) {
        throw new Error('Update category route failed');
      }
    });
  }

  /** 删除分类并在同一事务内置空关联文章的 `categoryId`、清理动态路由与角色路由关联 */
  public async removeCategoriesWithRoutes(ids: readonly EntityId[]): Promise<void> {
    const normalizedIds = Array.from(new Set(ids.map(String)));

    await this.transactionService.runInTransaction(async (manager) => {
      await manager
        .getRepository(ArticleEntity)
        .update({ categoryId: In(normalizedIds) }, { categoryId: null });

      const delRes = await manager.getRepository(CategoryEntity).delete({ id: In(normalizedIds) });
      if ((delRes.affected ?? 0) === 0) {
        throw AppError.notFound('文章分类不存在');
      }

      await this.routeService.deleteRoute({ categoryIds: normalizedIds }, manager);
    });
  }
}

@Controller('categories')
export class CategoryController {
  constructor(
    private readonly categoryService: CategoryService,
    private readonly tagService: TagService
  ) {}

  @Public()
  @Get()
  public async findAll(@Query() query: GetCategoriesQueryDto) {
    return this.categoryService.findCategories(query);
  }

  @Post()
  @MinRoleLevel(2)
  @AuditLog({
    module: 'category',
    action: 'create',
    description: '创建文章分类',
    targetType: 'category'
  })
  @ResponseMessage('创建成功')
  public async create(@Body() dto: CreateOrUpdateCategoryDto) {
    const id = await this.categoryService.createCategoryWithRoute(dto);
    return { id };
  }

  @Post('batch-delete')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'category',
    action: 'batch_delete',
    description: '批量删除文章分类',
    targetType: 'category'
  })
  @ResponseMessage('删除成功')
  public async removeBatch(@Body() dto: BatchIdsDto) {
    await this.categoryService.removeCategoriesWithRoutes(dto.ids);
    return null;
  }

  @Public()
  @Get(':id/tags')
  @ResponseMessage('获取分类下的标签成功')
  public async getTagsByCategory(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    return this.tagService.findTagsByCategoryId(id);
  }

  @Put(':id')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'category',
    action: 'update',
    description: '更新文章分类',
    targetType: 'category'
  })
  @ResponseMessage('修改成功')
  public async update(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @Body() dto: CreateOrUpdateCategoryDto
  ) {
    await this.categoryService.updateCategoryWithRoute(id, dto);
    return null;
  }

  @Delete(':id')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'category',
    action: 'delete',
    description: '删除单条文章分类',
    targetType: 'category'
  })
  @ResponseMessage('删除成功')
  public async removeById(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    await this.categoryService.removeCategoriesWithRoutes([id]);
    return null;
  }
}

@Module({
  imports: [RouteModule, TagModule],
  controllers: [CategoryController],
  providers: [CategoryService],
  exports: [CategoryService]
})
export class CategoryModule {}
