/**
 * @fileoverview 文章阅读、后台管理、Markdown 导入导出、审核与配图上传控制器
 * @description
 *   注意静态子路径（`/articles/hot`、`/articles/export`、`/articles/import`、`/articles/batch-delete`）
 *   严格声明在动态参数路由 `/articles/:id` 之前，防止路由贪婪匹配冲突。
 */
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AuditLog,
  CurrentUser,
  MinRoleLevel,
  OptionalAuth,
  Public,
  RateLimit,
  ResponseMessage,
  SkipEnvelope
} from '../../common/decorators';
import { BatchIdsDto } from '../../common/dto/common.dto';
import {
  UploadFiles,
  type NormalizedUploadedFile,
  type RequestWithUploadedFiles
} from '../../common/interceptors/file-upload.helper';
import { withDynamicMessage } from '../../common/interceptors/response-transform.interceptor';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { clearCacheFiles } from '../../common/utils/file.util';
import { ArticleService } from './article.service';
import {
  AdminListArticlesQueryDto,
  CreateArticleDto,
  ExportArticlesQueryDto,
  GetHotArticlesQueryDto,
  ImportArticleDto,
  LoadMoreArticlesQueryDto,
  ReviewArticleDto,
  UpdateArticleDto
} from './dto/article.dto';

const IMAGE_MIME_WHITELIST = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'] as const;

@Controller()
export class ArticleController {
  constructor(private readonly articleService: ArticleService) {}

  // ======================== 1. 前台公开与静态路径（置于 /:id 之前） ========================

  @Public()
  @Get('articles')
  @ResponseMessage('获取文章列表成功')
  public async loadMore(@Query() query: LoadMoreArticlesQueryDto) {
    return this.articleService.loadMoreArticle(query);
  }

  @Public()
  @Get('articles/hot')
  @ResponseMessage('获取文章列表成功')
  public async findHotArticles(@Query() query: GetHotArticlesQueryDto) {
    return this.articleService.findArticle({
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 5,
      sort: 'hot',
      status: 1
    });
  }

  @Get('articles/export')
  @MinRoleLevel(2)
  @SkipEnvelope()
  @AuditLog({
    module: 'article',
    action: 'export',
    description: '导出文章 Markdown/ZIP',
    targetType: 'article'
  })
  public async exportArticles(
    @Query() query: ExportArticlesQueryDto,
    @CurrentUser() user: AuthUserClaims,
    @Res() res: Response
  ): Promise<void> {
    const { tempDir, filePath, downloadFileName } = await this.articleService.prepareExportArchive(
      query.ids,
      user
    );

    try {
      const stat = await fs.promises.stat(filePath);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename=${encodeURIComponent(downloadFileName)}`
      );
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(stat.size));

      await pipeline(fs.createReadStream(filePath), res);
    } finally {
      clearCacheFiles([tempDir], 5000);
    }
  }

  @Post('articles')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'article',
    action: 'create',
    description: '在线发布文章',
    targetType: 'article'
  })
  @UploadFiles({ image: { type: IMAGE_MIME_WHITELIST, require: false, multiple: false } }, 3)
  public async createFromContent(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: CreateArticleDto,
    @Req() req: RequestWithUploadedFiles
  ) {
    const coverFile = req.uploadedFiles?.image as NormalizedUploadedFile | undefined;
    const { id, status, message } = await this.articleService.createFromContent(
      user,
      dto,
      coverFile,
      req.uploadedFilepaths || []
    );
    return withDynamicMessage({ id, status }, message);
  }

  @Post('articles/import')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'article',
    action: 'import',
    description: '导入 Markdown 文章',
    targetType: 'article'
  })
  @UploadFiles(
    {
      file: { type: ['text/markdown', 'text/plain'], require: true, multiple: false },
      image: { type: IMAGE_MIME_WHITELIST, require: false, multiple: false }
    },
    3
  )
  public async createFromFile(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: ImportArticleDto,
    @Req() req: RequestWithUploadedFiles
  ) {
    const mdFile = req.uploadedFiles?.file as NormalizedUploadedFile | undefined;
    const coverFile = req.uploadedFiles?.image as NormalizedUploadedFile | undefined;
    const { id, status, message } = await this.articleService.createFromMarkdownFile(
      user,
      dto,
      mdFile,
      coverFile,
      req.uploadedFilepaths || []
    );
    return withDynamicMessage({ id, status }, message);
  }

  @Post('articles/batch-delete')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'article',
    action: 'batch_delete',
    description: '批量删除文章',
    targetType: 'article'
  })
  @ResponseMessage('删除成功')
  public async batchRemove(@Body() dto: BatchIdsDto, @CurrentUser() user: AuthUserClaims) {
    return this.articleService.removeArticlesByIds(dto.ids, user);
  }

  @Get('admin/articles/:id/source')
  @MinRoleLevel(2)
  @ResponseMessage('获取文章原稿成功')
  public async findSourceById(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.articleService.getArticleSourceForAdmin(id, user);
  }

  @Patch('admin/articles/:id/review')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'article',
    action: 'review',
    description: '审核用户发布文章',
    targetType: 'article'
  })
  public async review(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @Body() dto: ReviewArticleDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    const result = await this.articleService.reviewArticle(id, dto, user);
    return withDynamicMessage(
      result,
      dto.action === 'approve' ? '审核通过，文章已正式发布' : '已驳回该文章'
    );
  }

  @Get('admin/articles')
  @MinRoleLevel(2)
  @ResponseMessage('获取文章列表成功')
  public async findAll(
    @Query() query: AdminListArticlesQueryDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.articleService.findArticle({
      categoryId: query.categoryId,
      keyword: query.keyword,
      tagId: query.tagId,
      publishTimeRange: query.publishTimeRange,
      status: query.status,
      isTop: query.isTop,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sort: query.sort,
      ...(Number(user.role) === 1 ? { username: query.author } : { userId: String(user.userId) })
    });
  }

  @Post('uploads/article-images')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'upload',
    action: 'upload_article_image',
    description: '上传文章 Markdown 配图',
    targetType: 'article'
  })
  @UploadFiles({ images: { type: IMAGE_MIME_WHITELIST, require: true, multiple: true } }, 10)
  @ResponseMessage('图片上传成功')
  public async uploadImage(@Req() req: RequestWithUploadedFiles) {
    return this.articleService.uploadMarkdownImages(
      req.uploadedFiles?.images,
      req.uploadedFilepaths || []
    );
  }

  // ======================== 2. 单篇动态参数路由 ========================

  @OptionalAuth()
  @Get('articles/:id')
  @RateLimit({ prefix: 'article_detail', windowSeconds: 60, max: 60 })
  @ResponseMessage('获取文章详情成功')
  public async findById(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims | null
  ) {
    const viewerId = user?.userId ? String(user.userId) : null;
    const viewerRole = user?.role ?? 4;
    return this.articleService.getProtectedArticleDetail(id, viewerId, viewerRole);
  }

  @Public()
  @Post('articles/:id/views')
  @RateLimit({ prefix: 'article_view', windowSeconds: 60, max: 60 })
  @ResponseMessage('阅读量上报成功')
  public async reportView(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    return this.articleService.reportArticleView(id);
  }

  @Put('articles/:id')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'article',
    action: 'update',
    description: '编辑更新文章',
    targetType: 'article'
  })
  @UploadFiles({ image: { type: IMAGE_MIME_WHITELIST, require: false, multiple: false } }, 3)
  public async update(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: UpdateArticleDto,
    @Req() req: RequestWithUploadedFiles
  ) {
    const coverFile = req.uploadedFiles?.image as NormalizedUploadedFile | undefined;
    const { status, message } = await this.articleService.updateArticleById(
      id,
      user,
      dto,
      coverFile,
      req.uploadedFilepaths || []
    );
    return withDynamicMessage({ status }, message);
  }

  @Delete('articles/:id')
  @MinRoleLevel(2)
  @AuditLog({
    module: 'article',
    action: 'delete',
    description: '删除单篇文章',
    targetType: 'article'
  })
  @ResponseMessage('删除成功')
  public async removeById(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.articleService.removeArticlesByIds([id], user);
  }
}
