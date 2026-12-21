/*
 * @Description: 文章分类控制器（事务联动 routes.category_id 显式索引列，支持 64-bit 雪花 ID 与排序权重）
 */
const { withTransaction } = require('../common/transaction');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const {
  createCategory,
  findCategories,
  updateCategory,
  removeCategory,
  getCategoryInfo
} = require('../service/category.service');
const { createRoute, updateRoute, deleteRoute } = require('../service/route.service');
const { findTagsByCategoryId } = require('../service/tag.service');

/**
 * 将分类路由标识（snake/kebab）转为小驼峰路由名
 */
function slugToRouteName(slug) {
  return String(slug)
    .replace(/[_-](\w)/g, (_, letter) => letter.toUpperCase())
    .replace(/^./, (match) => match.toLowerCase());
}

class CategoryController {
  /**
   * 创建文章分类并同步写入对应动态导航路由（同一事务强一致）
   */
  async create(ctx) {
    const { name, slug, description = '', sortOrder = 0 } = ctx.request.body;
    const icon = ctx.request.body.icon || slug;

    const created = await withTransaction(async (transaction) => {
      const res = await createCategory({ name, slug, icon, description, sortOrder }, transaction);
      if (!res) throw new Error('Create category failed');

      const categoryId = String(res.id);
      const route = await createRoute(
        {
          path: slug,
          name: slugToRouteName(slug),
          component: 'ArticleExplorer',
          categoryId,
          sortOrder,
          meta: {
            title: name,
            type: 'category',
            categoryId,
            icon: `icon-${icon}`
          }
        },
        transaction
      );
      if (!route) throw new Error('Create category route failed');
      return res;
    });

    ctx.ok({ id: String(created.id) }, '创建成功');
  }

  /**
   * 分页查询文章分类列表（按 sortOrder ASC, id ASC 排序）
   */
  async findAll(ctx) {
    const { pageNum = 1, pageSize = 10, name, createDate } = ctx.query;
    const res = await findCategories({ pageNum, pageSize, name, createDate });
    ctx.ok(res);
  }

  /**
   * 查询指定分类下关联的全部文章标签
   */
  async getTagsByCategory(ctx) {
    const categoryId = ctx.params.id;
    if (!isValidEntityId(categoryId)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    const tags = await findTagsByCategoryId(String(categoryId));
    ctx.ok(tags, '获取分类下的标签成功');
  }

  /**
   * 更新分类及对应动态路由（PUT /api/v1/categories/:id）
   */
  async update(ctx) {
    const { id } = ctx.request.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const { name, slug, description, sortOrder } = ctx.request.body;
    const icon = ctx.request.body.icon || slug;
    const categoryId = String(id);

    await withTransaction(async (transaction) => {
      const categoryByName = await getCategoryInfo({ id: categoryId, name }, false);
      if (categoryByName) throw AppError.conflict('分类名已存在');

      const categoryBySlug = await getCategoryInfo({ id: categoryId, slug }, false);
      if (categoryBySlug) throw AppError.conflict('分类路由标识已存在');

      const res = await updateCategory(
        { id: categoryId, name, slug, icon, description, sortOrder },
        transaction
      );
      if (!res) throw AppError.notFound('文章分类不存在');

      const route = await updateRoute(
        {
          categoryId,
          path: slug,
          name: slugToRouteName(slug),
          sortOrder,
          meta: {
            title: name,
            type: 'category',
            categoryId,
            icon: `icon-${icon}`
          }
        },
        transaction
      );
      if (!route) throw new Error('Update category route failed');
    });

    ctx.ok(null, '修改成功');
  }

  /**
   * 内部共享逻辑：删除分类并同步删除对应动态路由
   */
  async _removeByIds(ctx, ids) {
    const normalizedIds = ids.map(String);
    await withTransaction(async (transaction) => {
      const res = await removeCategory(normalizedIds, transaction);
      if (!res) throw AppError.notFound('文章分类不存在');

      await deleteRoute({ categoryIds: normalizedIds }, transaction);
    });

    ctx.ok(null, '删除成功');
  }

  /**
   * 删除单个分类（DELETE /api/v1/categories/:id）
   */
  async removeById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._removeByIds(ctx, [String(id)]);
  }

  /**
   * 批量删除分类（POST /api/v1/categories/batch-delete）
   */
  async remove(ctx) {
    const { ids } = ctx.request.body;
    return this._removeByIds(ctx, ids);
  }
}

const controller = new CategoryController();
['create', 'findAll', 'getTagsByCategory', 'update', 'removeById', 'remove'].forEach((method) => {
  controller[method] = controller[method].bind(controller);
});

module.exports = controller;
