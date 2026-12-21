/*
 * @Description: 文章标签控制器（支持 64-bit 雪花 ID、单删与批量删接口）
 */
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const { createTag, findAllTags, updateTag, removeTag } = require('../service/tag.service');

class TagController {
  /**
   * 创建文章标签（唯一性由前置 verifyTag 中间件保证）
   */
  async create(ctx) {
    const { name } = ctx.request.body;
    const { role } = ctx.state.user;

    const newTag = await createTag(name, role);
    if (!newTag) throw new Error('Create tag failed');

    ctx.ok({ id: String(newTag.id) }, '操作成功');
  }

  /**
   * 分页查询标签列表（附带每条标签关联文章数）
   */
  async findAll(ctx) {
    const { pageNum = 1, pageSize = 10, name, createDate, isBuiltin } = ctx.query;
    const normalizedBuiltin =
      isBuiltin !== undefined && isBuiltin !== '' ? Number(isBuiltin) === 1 : undefined;

    const res = await findAllTags({
      pageNum,
      pageSize,
      name,
      createDate,
      isBuiltin: normalizedBuiltin
    });

    ctx.ok(res);
  }

  /**
   * 更新标签名称（PUT /api/v1/tags/:id）
   */
  async update(ctx) {
    const { name } = ctx.request.body;
    const { id } = ctx.request.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const res = await updateTag({ id: String(id), name });
    if (!res) throw AppError.notFound('标签不存在');

    ctx.ok(null, '修改成功');
  }

  /**
   * 内部共享逻辑：按 ID 列表删除标签
   */
  async _removeByIds(ctx, ids) {
    const res = await removeTag(ids.map(String));
    if (!res) {
      throw AppError.notFound('标签不存在');
    }

    ctx.ok(null, '删除成功');
  }

  /**
   * 删除单个标签（DELETE /api/v1/tags/:id）
   */
  async removeById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._removeByIds(ctx, [String(id)]);
  }

  /**
   * 批量删除标签（POST /api/v1/tags/batch-delete）
   */
  async remove(ctx) {
    const { ids } = ctx.request.body;
    return this._removeByIds(ctx, ids);
  }
}

const controller = new TagController();
['create', 'findAll', 'update', 'removeById', 'remove'].forEach((method) => {
  controller[method] = controller[method].bind(controller);
});

module.exports = controller;
