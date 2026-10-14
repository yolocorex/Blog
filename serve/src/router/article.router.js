const Router = require('koa-router');

const {
  getHotArticlesSchema,
  getPaginationArticlesSchema,
  getLoadMoreArticlesSchema,
  deleteArticlesSchema,
  importArticleSchema,
  createArticleSchema,
  outputArticlesSchema,
  toggleArticleFavoriteSchema,
} = require('../constant/schema.js');

const { uploadMiddleware } = require('../middleware/upload.middleware');
const { auth, hadAdminPermission } = require('../middleware/auth.middleware.js');
const { joiValidate } = require('../middleware/validator.middleware.js');
const { verifyArticle } = require('../middleware/article.middleware.js');
const {
  create,
  findHotArticles,
  findAll,
  findById,
  remove,
  update,
  output,
  loadMore,
  createArticleFromFile,
  createArticleFromContent,
  toggleArticleFavorite,
  uploadImage,
  reportView,
} = require('../controller/article.controller.js');

const router = new Router({ prefix: '/article' });

// 获取热门文章(分页查询)
router.get('/list', joiValidate(getHotArticlesSchema), findHotArticles);

// 后台获取文章列表(分页查询)
router.get('/admin/list', auth, joiValidate(getPaginationArticlesSchema), findAll);

// 获取文章列表(滚动加载查询)
router.get('/scroll', joiValidate(getLoadMoreArticlesSchema), loadMore);

// 删除文章（单个删除和批量删除）
router.delete('/', auth, hadAdminPermission(2), joiValidate(deleteArticlesSchema), remove);

// 导入 Markdown 文件创建文章
router.post(
  '/import/file',
  auth,
  hadAdminPermission(2),
  joiValidate(importArticleSchema),
  uploadMiddleware(
    {
      file: { type: ['text/markdown'], require: true, multiple: false },
      image: { type: ['image/png', 'image/jpeg', 'image/jpg'], require: false, multiple: false },
    },
    5,
  ),
  createArticleFromFile,
);

// 通过 Markdown 内容创建文章
router.post(
  '/create/content',
  auth,
  hadAdminPermission(2),
  joiValidate(createArticleSchema),
  uploadMiddleware(
    {
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg'],
        require: false,
        multiple: false,
      },
    },
    5,
  ),
  createArticleFromContent,
);

// 文章导出（单个导出、批量导出和全部导出）
router.get('/output', auth, hadAdminPermission(2), joiValidate(outputArticlesSchema), output);

// 单个或批量收藏文章和取消收藏文章
router.post('/favorites', auth, joiValidate(toggleArticleFavoriteSchema), toggleArticleFavorite);

// 获取文章详情
router.get('/:id', findById);

// 文章阅读量上报（匿名可调，前端负责会话内去重）
router.post('/:id/view', reportView);

// 文章编辑
router.put(
  '/:id',
  auth,
  hadAdminPermission(2),
  uploadMiddleware(
    {
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg'],
        require: false,
        multiple: false,
      },
    },
    5,
  ),
  update,
);

// markdown 文章图片上传
router.post(
  '/upload/image',
  auth,
  hadAdminPermission(2),
  uploadMiddleware(
    {
      images: { type: ['image/png', 'image/jpeg', 'image/jpg'], require: true, multiple: true },
    },
    99,
  ),
  uploadImage,
);

module.exports = router;
