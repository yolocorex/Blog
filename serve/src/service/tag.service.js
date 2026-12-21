/*
 * @Description: 标签领域服务（64-bit 雪花 ID、安全分页上限与 ONLY_FULL_GROUP_BY 兼容统计）
 */
const { Sequelize, Op } = require('sequelize');

const {
  tag: Tag,
  article: Article,
  category: Category,
  articleTag: ArticleTag
} = require('../model/index');
const { withTransaction } = require('../common/transaction');
const { yyyymmddToDateTime } = require('../utils/index');
const { parsePagination } = require('../common/pagination');

class TagService {
  /**
   * 按名称查询标签
   *
   * @param {string} name 标签名
   * @returns {Promise<object|null>}
   */
  async getTagByName(name) {
    const res = await Tag.findOne({ where: { name } });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 获取标签信息（兼容 tag.middleware 调用）
   *
   * @param {{ name: string }} params 查询条件
   * @returns {Promise<object|null>}
   */
  async getTagInfo({ name }) {
    return this.getTagByName(name);
  }

  /**
   * 创建标签（超管创建标记为内置标签）
   *
   * @param {string} name 标签名
   * @param {number} role 操作者角色
   * @returns {Promise<object|null>}
   */
  async createTag(name, role) {
    const res = await Tag.create({
      name,
      isBuiltin: role === 1
    });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 分页查询标签列表
   *
   * @param {object} query 筛选与分页参数
   * @returns {Promise<{ list: object[], total: number, pageNum: number, pageSize: number }>}
   */
  async findAllTags({ pageNum, pageSize, name, createDate, isBuiltin }) {
    const pagination = parsePagination({ pageNum, pageSize });
    const whereOpt = {};

    if (name) whereOpt.name = { [Op.like]: `%${name}%` };
    if (isBuiltin !== undefined) whereOpt.isBuiltin = isBuiltin;

    if (createDate) {
      const [start, end] = String(createDate).split(',');
      if (start && end) {
        whereOpt.createdAt = {
          [Op.between]: [yyyymmddToDateTime(start.trim()), yyyymmddToDateTime(end.trim(), true)]
        };
      } else if (start) {
        whereOpt.createdAt = { [Op.gte]: yyyymmddToDateTime(start.trim()) };
      } else if (end) {
        whereOpt.createdAt = { [Op.lte]: yyyymmddToDateTime(end.trim(), true) };
      }
    }

    const { count, rows } = await Tag.findAndCountAll({
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ],
      limit: pagination.limit,
      offset: pagination.offset,
      where: whereOpt,
      attributes: ['id', 'name', 'isBuiltin', 'createdAt']
    });

    return {
      total: count,
      list: rows.map((row) => row.get({ plain: true })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 查询指定分类下已发布文章关联的所有标签及文章数（兼容 ONLY_FULL_GROUP_BY）
   *
   * @param {string} categoryId 分类雪花 ID
   * @returns {Promise<Array<{ id: string, name: string, articleCount: number }>>}
   */
  async findTagsByCategoryId(categoryId) {
    const tags = await Tag.findAll({
      include: [
        {
          model: Article,
          as: 'articles',
          required: true,
          attributes: [],
          where: { status: 1 },
          through: { attributes: [] },
          include: [
            {
              model: Category,
              as: 'category',
              required: true,
              attributes: [],
              where: { id: categoryId }
            }
          ]
        }
      ],
      group: ['tag.id', 'tag.name'],
      attributes: [
        'id',
        'name',
        [Sequelize.fn('COUNT', Sequelize.col('articles.id')), 'articleCount']
      ]
    });

    return tags.map((row) => row.get({ plain: true }));
  }

  /**
   * 更新标签名
   *
   * @param {{ id: string, name: string }} payload 参数
   * @returns {Promise<boolean>}
   */
  async updateTag({ id, name }) {
    const res = await Tag.update({ name }, { where: { id } });
    return res[0] > 0;
  }

  /**
   * 批量删除标签（逻辑外键策略：同一事务内先清理 article_tags 关联）
   *
   * @param {string[]} ids 标签雪花 ID 数组
   * @returns {Promise<boolean>}
   */
  async removeTag(ids) {
    return withTransaction(async (transaction) => {
      await ArticleTag.destroy({ where: { tagId: ids }, transaction });
      const res = await Tag.destroy({ where: { id: ids }, transaction });
      return res > 0;
    });
  }

  /**
   * 校验目标标签（单个或数组）中是否包含系统内置标签
   *
   * @param {string|string[]} idOrIds 标签雪花 ID 或数组
   * @returns {Promise<boolean>}
   */
  async isSystemTag(idOrIds) {
    const tag = await Tag.findOne({
      where: {
        id: idOrIds,
        isBuiltin: true
      },
      attributes: ['id']
    });
    return Boolean(tag);
  }
}

module.exports = new TagService();
