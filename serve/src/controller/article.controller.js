/*
 * @Description: 文章业务控制器（支持 64-bit 雪花 ID、托管事务、归属权防越权、状态/置顶与流安全防穿越导出）
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const send = require('koa-send');
const archiver = require('archiver');
const { randomUUID } = require('crypto');

const { withTransaction } = require('../common/transaction');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

const { clearCacheFiles, decodeFile } = require('../utils/index');
const { uploadImageToGitHub, cleanupGitHubImageSafely } = require('../infra/storage.service');
const { sealArticleContent } = require('../infra/articleCrypto.service');
const siteSettingService = require('../service/siteSetting.service');

const {
  findArticle,
  findOneArticle,
  reportArticleView,
  removeArticle,
  updateArticle,
  outputArticle,
  createArticle,
  loadMoreArticle,
  getArticleInfo,
  getArticleOwnerById,
  findArticlesOwners,
  reviewArticle
} = require('../service/article.service');

const { articleMaintenanceSchema } = require('../validators/article.validator.js');

/**
 * 清洗导出文件名或分类目录名，阻断 `../` 路径穿越与非法文件系统字符
 */
function sanitizePathSegment(rawName, fallback = 'untitled') {
  const cleaned = String(rawName || '')
    .replace(/\.\./g, '')
    .replace(/[/\\:*?"<>|]/g, '')
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);

  return cleaned || fallback;
}

/**
 * 为目录内同名 Markdown 文件生成不冲突的安全文件名
 */
function allocateUniqueMdFileName(usedNames, title, articleId) {
  const base = sanitizePathSegment(title, `article_${articleId}`);
  let candidate = `${base}.md`;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base}_${suffix}.md`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

/**
 * 安全解析 tagIds（兼容数组与 multipart 传来的 JSON 字符串，统一转为字符串数组）
 */
function parseTagIds(rawTagIds) {
  let list = null;
  if (Array.isArray(rawTagIds)) {
    list = rawTagIds;
  } else if (typeof rawTagIds === 'string') {
    try {
      const parsed = JSON.parse(rawTagIds);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return null;
    }
  }
  return list ? list.map(String) : null;
}

/**
 * 解析可选布尔字段（兼容 multipart/form-data 字符串 'true'/'false'/'1'/'0'）
 */
function parseOptionalBoolean(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1' || value === 1) return true;
  if (value === 'false' || value === '0' || value === 0) return false;
  return undefined;
}

/**
 * 上传图片至 GitHub 图床（上游异常统一转为 50200 UPSTREAM_ERROR 并记录日志）
 */
async function uploadToStorageOrThrow(filepath, mimetype, dirType) {
  const buffer = await fs.promises.readFile(filepath);
  try {
    const { cdnUrl } = await uploadImageToGitHub(buffer, mimetype, dirType);
    if (!cdnUrl) throw new Error('Empty cdnUrl');
    return cdnUrl;
  } catch (err) {
    logger.error({ err: err?.message, dirType }, 'upload_image_upstream_failed');
    throw AppError.upstream('图片上传服务暂不可用，请稍后重试');
  }
}

/**
 * 将指定目录异步打包为 zip 文件，严格等待输出流 close 事件完成刷盘
 */
function createZipArchive(sourceDir, targetZipPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(targetZipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize().catch(reject);
  });
}

class ArticleController {
  /**
   * 获取热门文章列表（前台仅查询 status=1 已发布文章）
   */
  async findHotArticles(ctx) {
    const { pageNum = 1, pageSize = 5 } = ctx.query;
    const res = await findArticle({
      pageNum,
      pageSize,
      sort: 'hot',
      status: 1
    });

    ctx.ok(res, '获取文章列表成功');
  }

  /**
   * 后台分页查询文章列表（超管可查全站并按作者筛选；普通管理员隔离为仅查本人文章）
   */
  async findAll(ctx) {
    const {
      keyword,
      categoryId,
      tagId,
      publishTimeRange,
      author,
      status,
      isTop,
      sort = 'new',
      pageNum = 1,
      pageSize = 10
    } = ctx.query;

    const params = {
      categoryId,
      keyword,
      tagId,
      publishTimeRange,
      status,
      isTop: parseOptionalBoolean(isTop),
      pageNum,
      pageSize,
      sort
    };

    if (ctx.state.user.role === 1) {
      params.username = author;
    } else {
      params.userId = String(ctx.state.user.userId);
    }

    const res = await findArticle(params);
    ctx.ok(res, '获取文章列表成功');
  }

  /**
   * 前台游标滚动查询已发布文章列表
   */
  async loadMore(ctx) {
    const {
      keyword,
      tagId = '',
      categoryId,
      lastId,
      lastSortValue,
      limit = 20,
      sort = 'new'
    } = ctx.query;

    const res = await loadMoreArticle({
      keyword,
      tagId,
      categoryId,
      lastId,
      lastSortValue,
      limit,
      sort
    });
    ctx.ok(res, '获取文章列表成功');
  }

  /**
   * 前台获取单篇文章详情（剥离明文 content 改为每请求动态 AES-256-GCM 密文信封 contentProtected，防 DevTools 直接扒取原稿）
   */
  async findById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const currentUserId = ctx.state.user?.userId ? String(ctx.state.user.userId) : null;
    const currentRole = ctx.state.user?.role ?? 4;

    const res = await findOneArticle(String(id), currentUserId, currentRole);
    if (!res) throw AppError.notFound('文章不存在或无权访问');

    const { content, ...safeMeta } = res;
    const contentProtected = sealArticleContent(String(id), content || '');

    ctx.ok({ ...safeMeta, contentProtected }, '获取文章详情成功');
  }

  /**
   * 后台管理获取文章原始 Markdown 源码（仅管理员鉴权 + 作者归属权/超管校验，与公开阅读接口物理隔离）
   */
  async findSourceById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const currentUserId = String(ctx.state.user.userId);
    const currentRole = Number(ctx.state.user.role);
    const res = await findOneArticle(String(id), currentUserId, currentRole);
    if (!res) throw AppError.notFound('文章不存在或无权访问');

    if (currentRole !== 1 && String(res.userId) !== currentUserId) {
      throw AppError.forbidden('仅文章作者或超级管理员可获取原始 Markdown 源码');
    }

    ctx.ok(res, '获取文章原稿成功');
  }

  /**
   * 文章阅读量原子上报（匿名可调 + 限流 + 雪花 ID 校验）
   */
  async reportView(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const res = await reportArticleView(String(id));
    if (!res) throw AppError.notFound('文章不存在');

    ctx.ok(null, '阅读量上报成功');
  }

  /**
   * 内部共享逻辑：删除指定文章 ID 列表（普通管理员严格校验全部目标文章归属权）
   */
  async _removeByIds(ctx, ids) {
    const normalizedIds = ids.map(String);
    const { userId, role } = ctx.state.user;

    await withTransaction(async (transaction) => {
      const owners = await findArticlesOwners(normalizedIds, transaction);
      if (owners.length === 0) throw AppError.notFound('文章不存在');

      if (role !== 1) {
        const hasUnauthorized = owners.some((item) => String(item.userId) !== String(userId));
        if (hasUnauthorized || owners.length !== normalizedIds.length) {
          throw AppError.forbidden();
        }
      }

      const removed = await removeArticle(normalizedIds, transaction);
      if (!removed) throw new Error('Remove article failed');
    });

    ctx.ok(null, '删除成功');
  }

  /**
   * 删除单篇文章（DELETE /api/v1/articles/:id）
   */
  async removeById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._removeByIds(ctx, [String(id)]);
  }

  /**
   * 批量删除文章（POST /api/v1/articles/batch-delete）
   */
  async remove(ctx) {
    const { ids } = ctx.request.body;
    return this._removeByIds(ctx, ids);
  }

  /**
   * 编辑文章（校验存在性、归属权与标题唯一性，事务提交后再异步清理旧封面）
   */
  async update(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    let coverImage = '';
    const { image } = ctx.request.files || {};
    const { userId, role } = ctx.state.user;

    try {
      const { image: _ignoredImage, ...rest } = ctx.request.body || {};
      const params = { ...rest };

      if (params.tagIds !== undefined) {
        const parsedTags = parseTagIds(params.tagIds);
        if (!parsedTags) {
          throw AppError.badRequest('tagIds 格式必须为合法数组');
        }
        params.tagIds = parsedTags;
      }

      if (params.isTop !== undefined) {
        params.isTop = parseOptionalBoolean(params.isTop);
      }

      const { error } = articleMaintenanceSchema.validate(params);
      if (error) {
        throw AppError.badRequest(error.details.map((detail) => detail.message).join('；'));
      }

      // 在上传图片前先校验归属与标题冲突，避免无效图床写入
      const existingArticle = await getArticleOwnerById(String(id));
      if (!existingArticle) {
        throw AppError.notFound('文章不存在');
      }
      if (role !== 1 && String(existingArticle.userId) !== String(userId)) {
        throw AppError.forbidden();
      }

      const duplicate = await getArticleInfo({
        userId: String(existingArticle.userId),
        title: params.title,
        id: String(id)
      });
      if (duplicate) {
        throw AppError.conflict('文章标题已存在');
      }

      if (image) {
        coverImage = await uploadToStorageOrThrow(image.filepath, image.mimetype, 'cover');
      }

      // 若开启全站发文审核，非超级管理员编辑非草稿文章时进入「待审核（status=3）」状态并重置历史审核备注
      const reviewEnabled = await siteSettingService.isArticleReviewEnabled();
      const requestedStatus = params.status !== undefined ? Number(params.status) : undefined;
      let resolvedStatus = requestedStatus;
      let clearReviewMeta = false;
      if (role !== 1) {
        if (requestedStatus === 0) {
          resolvedStatus = 0;
        } else if (reviewEnabled) {
          resolvedStatus = 3;
          clearReviewMeta = true;
        } else {
          resolvedStatus = 1;
          clearReviewMeta = true;
        }
      }

      const { oldCoverImage } = await withTransaction(async (transaction) => {
        const result = await updateArticle(
          {
            id: String(id),
            categoryId: String(params.categoryId),
            content: params.content,
            tagIds: params.tagIds,
            title: params.title,
            summary: params.summary,
            status: resolvedStatus,
            isTop: role === 1 ? params.isTop : undefined,
            coverImage,
            clearReviewMeta
          },
          transaction
        );
        if (!result.updated) throw new Error('Update article failed');
        return result;
      });

      if (oldCoverImage) {
        cleanupGitHubImageSafely(oldCoverImage, 'cleanup_old_cover');
      }

      ctx.ok(
        { status: resolvedStatus },
        resolvedStatus === 3 ? '文章已修改并重新提交审核' : '修改成功'
      );
    } catch (err) {
      if (coverImage) {
        cleanupGitHubImageSafely(coverImage, 'rollback_new_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }

  /**
   * 文章导出（单篇直出 .md，多篇/全量按安全路径打包 .zip 并等待流完全落盘后再发送）
   */
  async output(ctx) {
    const { ids } = ctx.query;
    const { userId, role } = ctx.state.user;
    const uuid = randomUUID().replace(/-/g, '_');
    const tempDir = path.join(os.tmpdir(), `article_exports_${uuid}_${userId}`);
    const zipName = 'mdFiles.zip';
    let safeFileName = '';

    try {
      const res = await outputArticle(ids, String(userId), role);
      if (!res.length) throw AppError.notFound('没有可导出的文章');

      await fs.promises.mkdir(tempDir, { recursive: true });

      if (res.length === 1) {
        const article = res[0];
        const usedNames = new Set();
        safeFileName = allocateUniqueMdFileName(usedNames, article.title, String(article.id));
        await fs.promises.writeFile(path.join(tempDir, safeFileName), article.content, 'utf8');
      } else {
        const mdRootDir = path.join(tempDir, 'mdFiles');
        await fs.promises.mkdir(mdRootDir, { recursive: true });

        if (ids) {
          const usedNames = new Set();
          for (const article of res) {
            const fileName = allocateUniqueMdFileName(usedNames, article.title, String(article.id));
            await fs.promises.writeFile(path.join(mdRootDir, fileName), article.content, 'utf8');
          }
        } else {
          const usedByDir = new Map();
          for (const article of res) {
            const safeCategoryDir = sanitizePathSegment(
              article.category ? article.category.name : 'default',
              'default'
            );
            const categoryPath = path.join(mdRootDir, safeCategoryDir);
            if (!usedByDir.has(safeCategoryDir)) {
              usedByDir.set(safeCategoryDir, new Set());
              await fs.promises.mkdir(categoryPath, { recursive: true });
            }
            const fileName = allocateUniqueMdFileName(
              usedByDir.get(safeCategoryDir),
              article.title,
              String(article.id)
            );
            await fs.promises.writeFile(path.join(categoryPath, fileName), article.content, 'utf8');
          }
        }

        await createZipArchive(mdRootDir, path.join(tempDir, zipName));
      }

      const downloadFileName = res.length === 1 ? safeFileName : zipName;
      await send(ctx, downloadFileName, {
        root: tempDir,
        maxAge: 0,
        immutable: false,
        setHeaders: (response) => {
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader(
            'Content-Disposition',
            `attachment; filename=${encodeURIComponent(downloadFileName)}`
          );
          response.setHeader('Content-Type', 'application/octet-stream');
        }
      });
    } finally {
      clearCacheFiles([tempDir], 5000);
    }
  }

  /**
   * 通过上传 Markdown 文件导入创建文章（POST /api/v1/articles/import）
   */
  async createArticleFromFile(ctx) {
    const userId = String(ctx.state.user.userId);
    const { file, image } = ctx.request.files || {};
    const { title, summary, categoryId, status, isTop } = ctx.request.body;
    const files = Array.isArray(file) ? file : [file];
    let coverImage = '';

    try {
      const duplicate = await getArticleInfo({ userId, title });
      if (duplicate) {
        throw AppError.conflict('文章标题已存在');
      }

      if (image) {
        coverImage = await uploadToStorageOrThrow(image.filepath, image.mimetype, 'cover');
      }

      const fileData = await fs.promises.readFile(files[0].filepath, 'utf8');
      const { content } = decodeFile(fileData);
      const tagIds = parseTagIds(ctx.request.body.tagIds) || [];

      const role = Number(ctx.state.user.role);
      const reviewEnabled = await siteSettingService.isArticleReviewEnabled();
      const requestedStatus = status !== undefined ? Number(status) : 1;
      // 非超级管理员导入文章（非草稿）在审核开关开启时进入待审核（3）
      const finalStatus =
        role === 1 ? requestedStatus : requestedStatus === 0 ? 0 : reviewEnabled ? 3 : 1;

      const created = await withTransaction(async (transaction) => {
        const res = await createArticle(
          {
            title,
            summary,
            categoryId: String(categoryId),
            tagIds,
            userId,
            content,
            coverImage,
            status: finalStatus,
            isTop: role === 1 ? (parseOptionalBoolean(isTop) ?? false) : false
          },
          transaction
        );
        if (!res) throw new Error('Create article failed');
        return res;
      });

      ctx.ok(
        { id: String(created.id), status: finalStatus },
        finalStatus === 3 ? '文章已导入并提交审核，审核通过后将在前台展示' : '文章导入成功'
      );
    } catch (err) {
      if (coverImage) {
        cleanupGitHubImageSafely(coverImage, 'rollback_import_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }

  /**
   * 通过在线编辑器 Markdown 内容发布/保存文章（POST /api/v1/articles）
   */
  async createArticleFromContent(ctx) {
    const userId = String(ctx.state.user.userId);
    const { image } = ctx.request.files || {};
    const { title, summary, content, categoryId, status, isTop } = ctx.request.body;
    let coverImage = '';

    try {
      const duplicate = await getArticleInfo({ userId, title });
      if (duplicate) {
        throw AppError.conflict('文章标题已存在');
      }

      if (image) {
        coverImage = await uploadToStorageOrThrow(image.filepath, image.mimetype, 'cover');
      }

      const tagIds = parseTagIds(ctx.request.body.tagIds) || [];

      const role = Number(ctx.state.user.role);
      const reviewEnabled = await siteSettingService.isArticleReviewEnabled();
      const requestedStatus = status !== undefined ? Number(status) : 1;
      // 非超级管理员发布文章（非草稿）在审核开关开启时进入待审核（3）
      const finalStatus =
        role === 1 ? requestedStatus : requestedStatus === 0 ? 0 : reviewEnabled ? 3 : 1;

      const created = await withTransaction(async (transaction) => {
        const res = await createArticle(
          {
            title,
            summary,
            content,
            categoryId: String(categoryId),
            tagIds,
            userId,
            coverImage,
            status: finalStatus,
            isTop: role === 1 ? (parseOptionalBoolean(isTop) ?? false) : false
          },
          transaction
        );
        if (!res) throw new Error('Publish article failed');
        return res;
      });

      ctx.ok(
        { id: String(created.id), status: finalStatus },
        finalStatus === 3 ? '文章已提交审核，待超级管理员审核通过后将展示在前台' : '文章发布成功'
      );
    } catch (err) {
      if (coverImage) {
        cleanupGitHubImageSafely(coverImage, 'rollback_publish_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }

  /**
   * 超级管理员审核文章（PATCH /api/v1/admin/articles/:id/review）
   */
  async review(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const { action, remark } = ctx.request.body;
    const res = await reviewArticle(String(id), { action, remark }, ctx.state.user);
    if (!res) throw AppError.notFound('文章不存在');

    ctx.ok(res, action === 'approve' ? '审核通过，文章已正式发布' : '已驳回该文章');
  }

  /**
   * 上传 Markdown 配图至 GitHub 图床并在 finally 中清理本地临时文件
   */
  async uploadImage(ctx) {
    const { images } = ctx.request.files || {};
    const imageList = Array.isArray(images) ? images : images ? [images] : [];
    const imageUrls = [];

    try {
      for (const image of imageList) {
        const cdnUrl = await uploadToStorageOrThrow(image.filepath, image.mimetype, 'md');
        imageUrls.push(cdnUrl);
      }

      ctx.ok({ imageUrls }, '图片上传成功');
    } catch (err) {
      imageUrls.forEach((url) => {
        cleanupGitHubImageSafely(url, 'rollback_markdown_image');
      });
      throw err;
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }
}

const controller = new ArticleController();
[
  'findHotArticles',
  'findAll',
  'loadMore',
  'findById',
  'findSourceById',
  'reportView',
  'removeById',
  'remove',
  'update',
  'review',
  'output',
  'createArticleFromFile',
  'createArticleFromContent',
  'uploadImage'
].forEach((method) => {
  controller[method] = controller[method].bind(controller);
});

module.exports = controller;
