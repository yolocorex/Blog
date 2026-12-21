/*
 * @Description: 企业级 RBAC 角色权限控制器
 */
const {
  listRoles,
  listRoleOptions,
  getRole,
  createRole,
  updateRole,
  deleteRole,
  getRoleRouteIds,
  replaceRoleRoutes
} = require('../service/role.service');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');

class RoleController {
  async findAll(ctx) {
    const list = await listRoles(ctx.query);
    ctx.ok(list, '获取角色列表成功');
  }

  async options(ctx) {
    const list = await listRoleOptions();
    ctx.ok(list, '获取角色选项成功');
  }

  async findById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('角色 ID 格式不合法');
    const role = await getRole({ id });
    if (!role) throw AppError.notFound('角色不存在');
    ctx.ok(role);
  }

  async create(ctx) {
    const created = await createRole(ctx.request.body);
    ctx.ok(created, '角色创建成功');
  }

  async update(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('角色 ID 格式不合法');
    const updated = await updateRole(id, ctx.request.body);
    ctx.ok(updated, '角色更新成功');
  }

  async remove(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('角色 ID 格式不合法');
    await deleteRole(id);
    ctx.ok(null, '角色删除成功');
  }

  async getRoutes(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('角色 ID 格式不合法');
    const routeIds = await getRoleRouteIds(id);
    ctx.ok({ roleId: String(id), routeIds }, '获取角色权限路由成功');
  }

  async updateRoutes(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('角色 ID 格式不合法');
    const routeIds = await replaceRoleRoutes(id, ctx.request.body.routeIds);
    ctx.ok({ roleId: String(id), routeIds }, '角色权限已保存并即时生效');
  }
}

module.exports = new RoleController();
