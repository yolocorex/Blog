/*
 * @Description: 收藏夹业务控制器（统一收敛收藏查询、单篇幂等收藏/取消收藏与批量操作）
 */
const { withTransaction } = require('../common/transaction');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');

const {
  loadMoreFavoriteArticle,
  findCategoriesByFavoriteId,
  addArticleFavorite,
  removeArticleFavorite,
  findFavoritesByArticleId
} = require('../service/favorite.service');
const { getExistingArticleIds, updateArticleFavoriteCount } = require('../service/article.service');
const { article: Article } = require('../model/index');
const notificationService = require('../service/notification.service');

class FavoriteController {
  /**
   * 游标滚动查询当前用户的收藏文章列表
   */
  async getFavoriteArticles(ctx) {
    const { categoryId, lastId, lastSortValue, limit = 10 } = ctx.query;
    const userId = String(ctx.state.user.userId);

    const res = await loadMoreFavoriteArticle({
      categoryId,
      lastId,
      lastSortValue,
      limit,
      userId
    });

    ctx.ok(res, '获取文章收藏列表成功');
  }

  /**
   * 查询当前用户收藏文章对应的全部分类及数量
   */
  async getCategoriesByFavorite(ctx) {
    const userId = String(ctx.state.user.userId);
    const categories = await findCategoriesByFavoriteId(userId);
    ctx.ok(categories, '获取收藏文章对应的分类成功');
  }

  /**
   * 内部共享逻辑：在单一事务内执行收藏/取消收藏并原子同步文章收藏计数（天然幂等）
   */
  async _toggleFavorites(ctx, articleIds, action) {
    const uniqueIds = Array.from(new Set(articleIds.map(String)));
    const userId = String(ctx.state.user.userId);
    let newlyAddedIds = [];

    await withTransaction(async (transaction) => {
      const validArticles = await getExistingArticleIds(uniqueIds, transaction);
      if (validArticles.length < uniqueIds.length) {
        throw AppError.notFound('部分目标文章不存在');
      }

      const existing = await findFavoritesByArticleId(uniqueIds, userId, transaction);
      const existingSet = new Set(existing.map((item) => String(item.articleId)));
      const existingIds = uniqueIds.filter((id) => existingSet.has(id));
      const newIds = uniqueIds.filter((id) => !existingSet.has(id));

      if (action === 'add') {
        if (newIds.length) {
          await addArticleFavorite(newIds, userId, transaction);
          const updated = await updateArticleFavoriteCount(newIds, 'add', transaction);
          if (!updated) throw new Error('Increment favorite count failed');
          newlyAddedIds = newIds;
        }
      } else if (existingIds.length) {
        await removeArticleFavorite(existingIds, userId, transaction);
        const updated = await updateArticleFavoriteCount(existingIds, 'remove', transaction);
        if (!updated) throw new Error('Decrement favorite count failed');
      }
    });

    if (action === 'add' && newlyAddedIds.length > 0) {
      void (async () => {
        const rows = await Article.findAll({
          attributes: ['id', 'title', 'userId'],
          where: { id: newlyAddedIds }
        });
        for (const art of rows) {
          if (!art.userId) continue;
          await notificationService.createNotification({
            fromUserId: userId,
            toUserId: art.userId,
            articleId: art.id,
            type: notificationService.NOTIFICATION_TYPE.FAVORITE_ARTICLE,
            title: `${ctx.state.user.username} 收藏了你的文章`,
            content: `《${art.title}》被加入收藏夹`,
            targetType: notificationService.TARGET_TYPE.ARTICLE,
            targetId: art.id,
            extra: { articleTitle: art.title }
          });
        }
      })();
    }

    ctx.ok(null, action === 'add' ? '收藏成功' : '取消收藏成功');
  }

  /**
   * 幂等收藏单篇文章（PUT /api/v1/favorites/:articleId）
   */
  async addOne(ctx) {
    const { articleId } = ctx.params;
    if (!isValidEntityId(articleId)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._toggleFavorites(ctx, [String(articleId)], 'add');
  }

  /**
   * 幂等取消收藏单篇文章（DELETE /api/v1/favorites/:articleId）
   */
  async removeOne(ctx) {
    const { articleId } = ctx.params;
    if (!isValidEntityId(articleId)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._toggleFavorites(ctx, [String(articleId)], 'remove');
  }

  /**
   * 批量收藏或取消收藏文章（POST /api/v1/favorites/batch）
   */
  async batchToggle(ctx) {
    const { articleIds, action } = ctx.request.body;
    return this._toggleFavorites(ctx, articleIds, action);
  }
}

const controller = new FavoriteController();
['getFavoriteArticles', 'getCategoriesByFavorite', 'addOne', 'removeOne', 'batchToggle'].forEach(
  (method) => {
    controller[method] = controller[method].bind(controller);
  }
);

module.exports = controller;
