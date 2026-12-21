/*
 * @Description: 收藏领域服务（64-bit 雪花 ID、事务内销毁与 limit+1 游标覆盖索引查询）
 */
const { Op } = require('sequelize');

const {
  article: Article,
  tag: Tag,
  category: Category,
  user: User,
  favorite: Favorite
} = require('../model/index');
const { isValidEntityId } = require('../common/idGenerator');
const { parseCursorLimit, buildCursorResult } = require('../common/pagination');

class FavoriteService {
  /**
   * 批量收藏文章（唯一键冲突自动忽略，保证幂等）
   *
   * @param {string[]} articleIds 文章雪花 ID 数组
   * @param {string} userId 操作用户雪花 ID
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<void>}
   */
  async addArticleFavorite(articleIds, userId, transaction) {
    await Favorite.bulkCreate(
      articleIds.map((articleId) => ({
        userId,
        articleId
      })),
      {
        ignoreDuplicates: true,
        transaction
      }
    );
  }

  /**
   * 批量取消收藏文章（在当前事务内原子执行）
   *
   * @param {string[]} articleIds 文章雪花 ID 数组
   * @param {string} userId 操作用户雪花 ID
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<number>} 受影响行数
   */
  async removeArticleFavorite(articleIds, userId, transaction) {
    return Favorite.destroy({
      where: {
        userId,
        articleId: { [Op.in]: articleIds }
      },
      transaction
    });
  }

  /**
   * 查询用户已收藏的指定文章集合
   *
   * @param {string[]} articleIds 文章雪花 ID 数组
   * @param {string} userId 用户雪花 ID
   * @param {import('sequelize').Transaction} [transaction] 可选事务对象
   * @returns {Promise<Array<{ articleId: string }>>}
   */
  async findFavoritesByArticleId(articleIds, userId, transaction) {
    const rows = await Favorite.findAll({
      where: { userId, articleId: articleIds },
      attributes: ['articleId'],
      transaction
    });
    return rows.map((row) => row.get({ plain: true }));
  }

  /**
   * 游标滚动查询当前用户收藏的文章列表（limit+1 精准计算 hasMore）
   *
   * @param {object} params 查询参数
   * @param {string} [params.categoryId] 分类雪花 ID
   * @param {string} [params.lastId] 上一页末尾收藏记录雪花 ID
   * @param {string} [params.lastSortValue] 上一页末尾收藏时间
   * @param {number|string} [params.limit=20] 单次条数（上限 100）
   * @param {string} params.userId 当前用户雪花 ID
   * @returns {Promise<{ list: object[], nextCursor: { lastId: string, lastSortValue: unknown } | null, hasMore: boolean }>}
   */
  async loadMoreFavoriteArticle({ categoryId, lastId, lastSortValue, limit, userId }) {
    const safeLimit = parseCursorLimit(limit, 20);
    const whereFavorite = { userId };

    if (lastId && lastSortValue) {
      whereFavorite[Op.or] = [
        { createdAt: { [Op.lt]: lastSortValue } },
        {
          createdAt: lastSortValue,
          id: { [Op.lt]: String(lastId) }
        }
      ];
    }

    const hasCategoryFilter = Boolean(categoryId && isValidEntityId(categoryId));

    const rows = await Favorite.findAll({
      where: whereFavorite,
      limit: safeLimit + 1,
      include: [
        {
          model: Article,
          where: hasCategoryFilter ? { categoryId: String(categoryId), status: 1 } : { status: 1 },
          as: 'article',
          required: true,
          attributes: { exclude: ['updatedAt', 'content'] },
          include: [
            {
              model: Tag,
              as: 'tags',
              attributes: ['id', 'name'],
              through: { attributes: [] }
            },
            {
              model: Category,
              as: 'category',
              attributes: ['id', 'name'],
              required: false
            },
            {
              model: User,
              as: 'user',
              attributes: ['id', 'username']
            }
          ]
        }
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ]
    });

    const plainRows = rows.map((row) => row.get({ plain: true }));
    return buildCursorResult(plainRows, safeLimit, (lastRecord) => ({
      lastId: String(lastRecord.id),
      lastSortValue: lastRecord.createdAt
    }));
  }

  /**
   * 查询用户已收藏文章所涉及的所有分类（兼容 ONLY_FULL_GROUP_BY）
   *
   * @param {string} userId 用户雪花 ID
   * @returns {Promise<Array<{ id: string, name: string }>>}
   */
  async findCategoriesByFavoriteId(userId) {
    const categories = await Category.findAll({
      attributes: ['id', 'name'],
      include: [
        {
          model: Article,
          as: 'articles',
          required: true,
          attributes: [],
          where: { status: 1 },
          include: [
            {
              model: Favorite,
              as: 'favorites',
              required: true,
              where: { userId },
              attributes: []
            }
          ]
        }
      ],
      group: ['category.id', 'category.name']
    });

    return categories.map((row) => row.get({ plain: true }));
  }
}

module.exports = new FavoriteService();
