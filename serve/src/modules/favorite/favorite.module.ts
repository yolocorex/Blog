/**
 * @fileoverview 用户收藏夹业务模块（FavoriteModule）
 * @description
 *   - 高并发幂等收藏：在 `TransactionService` 单一事务内采用 PostgreSQL `ON CONFLICT DO NOTHING`
 *     写入收藏记录，并仅针对**真实新增/真实移除**差集执行 `favorite_count` 原子增减，根绝并发双击导致计数漂移；
 *   - Keyset 游标滚动：`limit + 1` 无锁游标加载收藏文章列表（禁查 `TEXT content`）；
 *   - 低耦合通知投递：事务提交后通过 `DomainEventBus` 异步发送收藏站内信。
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
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn } from 'class-validator';
import { Brackets, In, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import { CurrentUser, ResponseMessage } from '../../common/decorators';
import { IsSnowflakeId } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import { withDynamicMessage } from '../../common/interceptors/response-transform.interceptor';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import { isValidEntityId } from '../../common/snowflake/id-generator';
import type { AuthUserClaims, CursorPaginatedResult, EntityId } from '../../common/types';
import { buildCursorResult, parseCursorLimit } from '../../common/utils/pagination.util';
import { CategoryEntity, FavoriteEntity } from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { ArticleModule } from '../article/article.module';
import { ArticleService } from '../article/article.service';
import { LoadMoreArticlesQueryDto } from '../article/dto/article.dto';

export class BatchToggleFavoriteDto {
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item: unknown) => String(item).trim()) : value
  )
  @IsArray({ message: 'articleIds 必须是数组' })
  @ArrayMinSize(1, { message: 'articleIds 至少包含一个元素' })
  @ArrayMaxSize(100, { message: 'articleIds 单次最多支持 100 项' })
  @IsSnowflakeId({ each: true, message: 'articleIds 中包含非法的雪花 ID' })
  articleIds!: EntityId[];

  @IsIn(['add', 'remove'], { message: 'action必须是add或remove' })
  action!: 'add' | 'remove';
}

@Injectable()
export class FavoriteService {
  constructor(
    @InjectRepository(FavoriteEntity)
    private readonly favoriteRepo: Repository<FavoriteEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categoryRepo: Repository<CategoryEntity>,
    private readonly articleService: ArticleService,
    private readonly transactionService: TransactionService,
    private readonly eventBus: DomainEventBus
  ) {}

  /**
   * 游标滚动查询当前用户收藏的已发布文章列表（`limit + 1` Keyset 游标，剔除大字段 `content`）
   */
  public async loadMoreFavoriteArticle(params: {
    categoryId?: string;
    lastId?: string;
    lastSortValue?: string;
    limit?: number | string;
    userId: EntityId;
  }): Promise<CursorPaginatedResult<Record<string, unknown>>> {
    const safeLimit = parseCursorLimit(params.limit, 20);
    const uid = String(params.userId);

    const qb = this.favoriteRepo
      .createQueryBuilder('fav')
      .innerJoin('fav.article', 'article', 'article.status = 1')
      .addSelect([
        'article.id',
        'article.userId',
        'article.categoryId',
        'article.title',
        'article.summary',
        'article.coverImage',
        'article.status',
        'article.isTop',
        'article.publishedAt',
        'article.wordCount',
        'article.viewCount',
        'article.favoriteCount',
        'article.commentCount',
        'article.createdAt'
      ])
      .leftJoin('article.tags', 'tags')
      .addSelect(['tags.id', 'tags.name'])
      .leftJoin('article.category', 'category')
      .addSelect(['category.id', 'category.name'])
      .leftJoin('article.user', 'author')
      .addSelect(['author.id', 'author.username'])
      .where('fav.user_id = :uid', { uid });

    if (params.categoryId && isValidEntityId(params.categoryId)) {
      qb.andWhere('article.category_id = :categoryId', {
        categoryId: String(params.categoryId)
      });
    }

    if (params.lastId && params.lastSortValue) {
      const cursorDate = new Date(params.lastSortValue);
      qb.andWhere(
        new Brackets((b) => {
          b.where('fav.created_at < :cursorDate', { cursorDate }).orWhere(
            '(fav.created_at = :cursorDate AND fav.id < :lastId)',
            { cursorDate, lastId: String(params.lastId) }
          );
        })
      );
    }

    qb.orderBy('fav.createdAt', 'DESC')
      .addOrderBy('fav.id', 'DESC')
      .take(safeLimit + 1);

    const rows = await qb.getMany();
    const plainRows = rows.map((fav) => ({
      id: String(fav.id),
      userId: String(fav.userId),
      articleId: String(fav.articleId),
      createdAt: fav.createdAt,
      updatedAt: fav.updatedAt,
      article: fav.article
        ? {
            id: String(fav.article.id),
            userId: fav.article.userId ? String(fav.article.userId) : null,
            categoryId: fav.article.categoryId ? String(fav.article.categoryId) : null,
            title: fav.article.title,
            summary: fav.article.summary,
            coverImage: fav.article.coverImage ?? null,
            status: fav.article.status,
            isTop: Boolean(fav.article.isTop),
            publishedAt: fav.article.publishedAt ?? null,
            wordCount: Number(fav.article.wordCount || 0),
            viewCount: Number(fav.article.viewCount || 0),
            favoriteCount: Number(fav.article.favoriteCount || 0),
            commentCount: Number(fav.article.commentCount || 0),
            createdAt: fav.article.createdAt,
            tags: (fav.article.tags || []).map((t) => ({ id: String(t.id), name: t.name })),
            category: fav.article.category
              ? { id: String(fav.article.category.id), name: fav.article.category.name }
              : null,
            user: fav.article.user
              ? { id: String(fav.article.user.id), username: fav.article.user.username }
              : null
          }
        : null
    }));

    return buildCursorResult(plainRows, safeLimit, (lastRecord) => ({
      lastId: String(lastRecord.id),
      lastSortValue: lastRecord.createdAt
    }));
  }

  /**
   * 查询当前用户已收藏文章所涉及的全部分类（PostgreSQL 严格 `GROUP BY` 聚合）
   */
  public async findCategoriesByFavoriteId(
    userId: EntityId
  ): Promise<Array<{ id: EntityId; name: string }>> {
    const rows = await this.categoryRepo
      .createQueryBuilder('category')
      .select(['category.id', 'category.name'])
      .innerJoin('category.articles', 'article', 'article.status = 1')
      .innerJoin(FavoriteEntity, 'fav', 'fav.article_id = article.id AND fav.user_id = :uid', {
        uid: String(userId)
      })
      .groupBy('category.id')
      .addGroupBy('category.name')
      .orderBy('category.id', 'ASC')
      .getMany();

    return rows.map((r) => ({ id: String(r.id), name: r.name }));
  }

  /**
   * 在单一事务内幂等执行收藏/取消收藏并原子同步文章收藏数，提交后异步投递通知
   */
  public async toggleFavorites(
    operator: AuthUserClaims,
    articleIds: readonly EntityId[],
    action: 'add' | 'remove'
  ): Promise<null> {
    const uniqueIds = Array.from(new Set(articleIds.map(String)));
    const userId = String(operator.userId);
    let newlyAddedIds: EntityId[] = [];

    await this.transactionService.runInTransaction(async (manager) => {
      const favRepo = manager.getRepository(FavoriteEntity);
      const validArticles = await this.articleService.getExistingArticleIds(uniqueIds, manager);
      if (validArticles.length < uniqueIds.length) {
        throw AppError.notFound('部分目标文章不存在');
      }

      const existing = await favRepo.find({
        select: ['articleId'],
        where: { userId, articleId: In(uniqueIds) }
      });
      const existingSet = new Set(existing.map((item) => String(item.articleId)));
      const existingIds = uniqueIds.filter((id) => existingSet.has(id));
      const newIds = uniqueIds.filter((id) => !existingSet.has(id));

      if (action === 'add') {
        if (newIds.length > 0) {
          const entities = newIds.map((articleId) => favRepo.create({ userId, articleId }));
          const insertRes = await favRepo
            .createQueryBuilder()
            .insert()
            .into(FavoriteEntity)
            .values(entities)
            .orIgnore()
            .returning(['article_id'])
            .execute();

          const insertedRows = Array.isArray(insertRes.raw)
            ? (insertRes.raw as Array<{
                article_id?: string | number;
                articleId?: string | number;
              }>)
            : [];
          const insertedArticleIds = Array.from(
            new Set(
              insertedRows
                .map((row) => row.article_id ?? row.articleId)
                .filter((val): val is string | number => val !== undefined && val !== null)
                .map(String)
            )
          );

          if (insertedArticleIds.length > 0) {
            await this.articleService.updateArticleFavoriteCount(
              insertedArticleIds,
              'add',
              manager
            );
            newlyAddedIds = insertedArticleIds;
          }
        }
      } else if (existingIds.length > 0) {
        const delRes = await favRepo.delete({ userId, articleId: In(existingIds) });
        if ((delRes.affected ?? 0) > 0) {
          await this.articleService.updateArticleFavoriteCount(existingIds, 'remove', manager);
        }
      }
    });

    if (action === 'add' && newlyAddedIds.length > 0) {
      const articles = await this.articleService.findArticlesBriefByIds(newlyAddedIds);
      for (const art of articles) {
        if (!art.userId) continue;
        this.eventBus.emitAsync('notification.dispatch', {
          fromUserId: userId,
          toUserId: art.userId,
          articleId: art.id,
          type: NOTIFICATION_TYPE.FAVORITE_ARTICLE,
          title: `${operator.username} 收藏了你的文章`,
          content: `《${art.title}》被加入收藏夹`,
          targetType: NOTIFICATION_TARGET_TYPE.ARTICLE,
          targetId: art.id,
          extra: { articleTitle: art.title }
        });
      }
    }

    return null;
  }
}

@Controller('favorites')
export class FavoriteController {
  constructor(private readonly favoriteService: FavoriteService) {}

  @Get('articles')
  @ResponseMessage('获取文章收藏列表成功')
  public async getFavoriteArticles(
    @Query() query: LoadMoreArticlesQueryDto,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.favoriteService.loadMoreFavoriteArticle({
      categoryId: query.categoryId,
      lastId: query.lastId,
      lastSortValue: query.lastSortValue,
      limit: query.limit ?? 10,
      userId
    });
  }

  @Get('categories')
  @ResponseMessage('获取收藏文章对应的分类成功')
  public async getCategoriesByFavorite(@CurrentUser('userId') userId: EntityId) {
    return this.favoriteService.findCategoriesByFavoriteId(userId);
  }

  @Post('batch')
  public async batchToggle(
    @Body() dto: BatchToggleFavoriteDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    await this.favoriteService.toggleFavorites(user, dto.articleIds, dto.action);
    return withDynamicMessage(null, dto.action === 'add' ? '收藏成功' : '取消收藏成功');
  }

  @Put(':articleId')
  @ResponseMessage('收藏成功')
  public async addOne(
    @Param('articleId', new SnowflakeIdPipe('资源 ID')) articleId: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.favoriteService.toggleFavorites(user, [articleId], 'add');
  }

  @Delete(':articleId')
  @ResponseMessage('取消收藏成功')
  public async removeOne(
    @Param('articleId', new SnowflakeIdPipe('资源 ID')) articleId: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.favoriteService.toggleFavorites(user, [articleId], 'remove');
  }
}

@Module({
  imports: [ArticleModule],
  controllers: [FavoriteController],
  providers: [FavoriteService],
  exports: [FavoriteService]
})
export class FavoriteModule {}
