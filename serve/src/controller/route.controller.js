/*
 * @Description: 动态路由与菜单配置管理控制器（全量 CRUD + 状态切换）
 */
const { listRoutes, createRoute, updateRoute, deleteRoute } = require('../service/route.service');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');

class RouteController {
  async findAll(ctx) {
    const { keyword, type, isEnabled, asTree } = ctx.query;
    const list = await listRoutes({
      keyword,
      type,
      isEnabled,
      asTree: asTree === true || asTree === 'true'
    });
    ctx.ok(list, '获取路由列表成功');
  }

  async create(ctx) {
    const {
      path,
      name,
      component,
      permissionCode = null,
      meta,
      nodeType = 'menu',
      parentId = null,
      categoryId = null,
      sortOrder = 0,
      isEnabled = true,
      grantRoleIds = null
    } = ctx.request.body;

    const res = await createRoute({
      path,
      name,
      component,
      permissionCode,
      meta,
      nodeType,
      parentId: parentId ? String(parentId) : null,
      categoryId: categoryId
        ? String(categoryId)
        : meta?.categoryId
          ? String(meta.categoryId)
          : null,
      sortOrder,
      isEnabled,
      grantRoleIds
    });

    ctx.ok(res, '页面路由创建成功');
  }

  async update(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('路由 ID 格式不合法');
    const updated = await updateRoute({ id, ...ctx.request.body });
    if (!updated) throw AppError.notFound('路由不存在');
    ctx.ok(null, '页面路由更新成功');
  }

  async toggleStatus(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('路由 ID 格式不合法');
    const updated = await updateRoute({ id, isEnabled: ctx.request.body.isEnabled });
    if (!updated) throw AppError.notFound('路由不存在');
    ctx.ok(null, ctx.request.body.isEnabled ? '已启用' : '已停用');
  }

  async remove(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('路由 ID 格式不合法');
    await deleteRoute({ id });
    ctx.ok(null, '页面路由删除成功');
  }
}

module.exports = new RouteController();
