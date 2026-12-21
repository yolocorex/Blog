/*
 * @Description: 文章阅读、后台管理、导入导出与文章配图上传路由（/api/v1）
 */
const Router = require('koa-router');

const {
  getHotArticlesSchema,
  getPaginationArticlesSchema,
  getLoadMoreArticlesSchema,
  deleteArticlesSchema,
  importArticleSchema,
  createArticleSchema,
  outputArticlesSchema,
  reviewArticleSchema
} = require('../validators/article.validator.js');

const { uploadMiddleware } = require('../middleware/upload.middleware');
const { auth, optionalAuth, hadAdminPermission } = require('../middleware/auth.middleware.js');
const { joiValidate } = require('../middleware/validator.middleware.js');
const { createRateLimiter } = require('../middleware/rateLimit.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  findHotArticles,
  findAll,
  findById,
  findSourceById,
  removeById,
  remove,
  update,
  review,
  output,
  loadMore,
  createArticleFromFile,
  createArticleFromContent,
  uploadImage,
  reportView
} = require('../controller/article.controller.js');

const router = new Router({ prefix: '/api/v1' });

const viewReportLimiter = createRateLimiter({
  prefix: 'article_view',
  windowSeconds: 60,
  max: 60
});

const articleDetailLimiter = createRateLimiter({
  prefix: 'article_detail',
  windowSeconds: 60,
  max: 60
});

// ======================== 前台公开与静态路径（置于 /:id 之前） ========================

// 前台游标滚动查询文章列表（仅返回 status=1 已发布文章）
router.get('/articles', joiValidate(getLoadMoreArticlesSchema), loadMore);

// 热门文章榜
router.get('/articles/hot', joiValidate(getHotArticlesSchema), findHotArticles);

// 文章导出（单篇 .md 或多篇/全量 .zip）
router.get(
  '/articles/export',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'export',
    description: '导出文章 Markdown/ZIP',
    targetType: 'article'
  }),
  joiValidate(outputArticlesSchema),
  output
);

// 在线编辑创建文章（uploadMiddleware 必须先于 joiValidate 解析 multipart）
router.post(
  '/articles',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'create',
    description: '在线发布文章',
    targetType: 'article'
  }),
  uploadMiddleware(
    {
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
        require: false,
        multiple: false
      }
    },
    3
  ),
  joiValidate(createArticleSchema),
  createArticleFromContent
);

// 导入 Markdown 文件创建文章
router.post(
  '/articles/import',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'import',
    description: '导入 Markdown 文章',
    targetType: 'article'
  }),
  uploadMiddleware(
    {
      file: { type: ['text/markdown'], require: true, multiple: false },
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
        require: false,
        multiple: false
      }
    },
    3
  ),
  joiValidate(importArticleSchema),
  createArticleFromFile
);

// 批量删除文章（普通管理员校验归属权）
router.post(
  '/articles/batch-delete',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'batch_delete',
    description: '批量删除文章',
    targetType: 'article'
  }),
  joiValidate(deleteArticlesSchema),
  remove
);

// 后台文章原稿详情（仅管理员 + 归属权校验，供后台编辑回显）
router.get('/admin/articles/:id/source', auth, hadAdminPermission(2), findSourceById);

// 超级管理员审核文章（通过/驳回）
router.patch(
  '/admin/articles/:id/review',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'article',
    action: 'review',
    description: '审核用户发布文章',
    targetType: 'article'
  }),
  joiValidate(reviewArticleSchema),
  review
);

// 后台文章分页列表（支持 status/isTop 筛选，普通管理员仅看本人文章）
router.get(
  '/admin/articles',
  auth,
  hadAdminPermission(2),
  joiValidate(getPaginationArticlesSchema),
  findAll
);

// Markdown 文章配图上传（统一上传域，单图 <= 10MB）
router.post(
  '/uploads/article-images',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'upload',
    action: 'upload_article_image',
    description: '上传文章 Markdown 配图',
    targetType: 'article'
  }),
  uploadMiddleware(
    {
      images: {
        type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
        require: true,
        multiple: true
      }
    },
    10
  ),
  uploadImage
);

// ======================== 单篇动态参数路由 ========================

// 获取单篇文章详情（IP 限流防批量拖库 + 动态加密正文载荷 + 可选鉴权）
router.get('/articles/:id', articleDetailLimiter, optionalAuth, findById);

// 文章阅读量上报（匿名可调 + IP 限流）
router.post('/articles/:id/views', viewReportLimiter, reportView);

// 编辑单篇文章（归属权与参数校验由控制器执行）
router.put(
  '/articles/:id',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'update',
    description: '编辑更新文章',
    targetType: 'article'
  }),
  uploadMiddleware(
    {
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'],
        require: false,
        multiple: false
      }
    },
    3
  ),
  update
);

// 删除单篇文章（归属权校验由控制器执行）
router.delete(
  '/articles/:id',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'article',
    action: 'delete',
    description: '删除单篇文章',
    targetType: 'article'
  }),
  removeById
);

module.exports = router;
