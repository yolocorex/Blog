/*
 * @Description: 用户收藏夹路由（/api/v1/favorites，含列表查询、分类聚合、单篇幂等收藏/取消及批量操作）
 */
const Router = require('koa-router');

const { auth } = require('../middleware/auth.middleware.js');
const { joiValidate } = require('../middleware/validator.middleware.js');
const { getLoadMoreArticlesSchema } = require('../validators/article.validator.js');
const { toggleArticleFavoriteSchema } = require('../validators/favorite.validator.js');
const {
  getFavoriteArticles,
  getCategoriesByFavorite,
  addOne,
  removeOne,
  batchToggle
} = require('../controller/favorite.controller.js');

const router = new Router({ prefix: '/api/v1/favorites' });

// 游标查询当前用户收藏文章列表
router.get('/articles', auth, joiValidate(getLoadMoreArticlesSchema), getFavoriteArticles);

// 查询收藏文章对应的分类及数量
router.get('/categories', auth, getCategoriesByFavorite);

// 批量收藏或取消收藏
router.post('/batch', auth, joiValidate(toggleArticleFavoriteSchema), batchToggle);

// 单篇幂等收藏
router.put('/:articleId', auth, addOne);

// 单篇幂等取消收藏
router.delete('/:articleId', auth, removeOne);

module.exports = router;
