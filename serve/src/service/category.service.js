/*
 * @Description: 分类领域服务（64-bit 雪花 ID、安全分页上限与 sortOrder 排序支持）
 */
const { Op } = require('sequelize');

const { category: Category, article: Article } = require('../model/index');
const { yyyymmddToDateTime } = require('../utils');
const { parsePagination } = require('../common/pagination');

class CategoryService {
  /**
   * 查找文章分类（支持按 ID 包含或排除排重）
   *
   * @param {object} query 查询条件
   * @param {boolean} [isTargetCategory=true] true 查指定 ID，false 排除指定 ID
   * @returns {Promise<object|null>}
   */
  async getCategoryInfo({ id, name, slug }, isTargetCategory = true) {
    const whereOpt = {};
    if (id) {
      whereOpt.id = isTargetCategory ? id : { [Op.ne]: id };
    }
    if (name) whereOpt.name = name;
    if (slug) whereOpt.slug = slug;

    const res = await Category.findOne({ where: whereOpt });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 创建分类
   *
   * @param {object} payload 分类数据
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<object|null>}
   */
  async createCategory({ name, slug, icon, description = null, sortOrder = 0 }, transaction) {
    const res = await Category.create(
      { name, slug, icon, description, sortOrder },
      { transaction }
    );
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 分页查询分类列表（按 sortOrder ASC, createdAt DESC 稳定排序）
   *
   * @param {object} query 筛选与分页参数
   * @returns {Promise<{ list: object[], total: number, pageNum: number, pageSize: number }>}
   */
  async findCategories({ pageNum, pageSize, name, createDate }) {
    const pagination = parsePagination({ pageNum, pageSize });
    const whereOpt = {};

    if (name) whereOpt.name = { [Op.like]: `%${name}%` };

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

    const { count, rows } = await Category.findAndCountAll({
      order: [
        ['sortOrder', 'ASC'],
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ],
      limit: pagination.limit,
      offset: pagination.offset,
      where: whereOpt,
      attributes: ['id', 'name', 'slug', 'icon', 'description', 'sortOrder', 'createdAt']
    });

    return {
      total: count,
      list: rows.map((row) => row.get({ plain: true })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 更新分类
   *
   * @param {object} payload 更新字段
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<boolean>}
   */
  async updateCategory({ id, name, slug, icon, description, sortOrder }, transaction) {
    const fields = { name, slug, icon };
    if (description !== undefined) fields.description = description;
    if (sortOrder !== undefined) fields.sortOrder = sortOrder;

    const res = await Category.update(fields, {
      where: { id },
      transaction
    });
    return res[0] > 0;
  }

  /**
   * 批量删除分类（逻辑外键策略：同一事务内先将关联文章的 category_id 置空）
   *
   * @param {string[]} ids 分类雪花 ID 数组
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<boolean>}
   */
  async removeCategory(ids, transaction) {
    await Article.update({ categoryId: null }, { where: { categoryId: ids }, transaction });

    const res = await Category.destroy({
      where: { id: ids },
      transaction
    });
    return res > 0;
  }
}

module.exports = new CategoryService();
