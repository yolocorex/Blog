/*
 * @Description: 企业级 RBAC 角色权限领域服务（64-bit 雪花 ID、事务级联 role_routes、防删除内置与被引用角色）
 */
const { Op } = require('sequelize');
const { role: Role, roleRoute: RoleRoute, route: Route, user: User } = require('../model/index');
const { withTransaction } = require('../common/transaction');
const { AppError } = require('../common/AppError');

class RoleService {
  /**
   * 查询角色列表（含绑定用户数与授权路由数聚合）
   */
  async listRoles({ keyword, isEnabled } = {}) {
    const where = {};
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: `%${keyword}%` } },
        { code: { [Op.like]: `%${keyword}%` } }
      ];
    }
    if (isEnabled !== undefined && isEnabled !== '') {
      where.isEnabled = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;
    }

    const rows = await Role.findAll({
      where,
      order: [
        ['sortOrder', 'ASC'],
        ['level', 'ASC'],
        ['id', 'ASC']
      ]
    });

    const roles = rows.map((row) => row.get({ plain: true }));
    if (roles.length === 0) return [];

    const roleIds = roles.map((r) => String(r.id));
    const [routeLinks, userRows] = await Promise.all([
      RoleRoute.findAll({
        attributes: ['roleId', 'routeId'],
        where: { roleId: { [Op.in]: roleIds } }
      }),
      User.findAll({
        attributes: ['roleId'],
        where: { roleId: { [Op.in]: roleIds } },
        paranoid: true
      })
    ]);

    const routeCountMap = new Map();
    for (const link of routeLinks) {
      const key = String(link.roleId);
      routeCountMap.set(key, (routeCountMap.get(key) || 0) + 1);
    }

    const userCountMap = new Map();
    for (const u of userRows) {
      const key = String(u.roleId);
      userCountMap.set(key, (userCountMap.get(key) || 0) + 1);
    }

    return roles.map((role) => ({
      ...role,
      id: String(role.id),
      routeCount: routeCountMap.get(String(role.id)) || 0,
      userCount: userCountMap.get(String(role.id)) || 0
    }));
  }

  /**
   * 查询启用中的精简角色下拉选项
   */
  async listRoleOptions() {
    const rows = await Role.findAll({
      attributes: ['id', 'code', 'name', 'level', 'dataScope', 'isBuiltin'],
      where: { isEnabled: true },
      order: [
        ['sortOrder', 'ASC'],
        ['level', 'ASC'],
        ['id', 'ASC']
      ]
    });
    return rows.map((row) => ({ ...row.get({ plain: true }), id: String(row.id) }));
  }

  /**
   * 按 ID 或 code 查询单个角色
   */
  async getRole({ id, code }) {
    const where = {};
    if (id) where.id = String(id);
    if (code) where.code = String(code);
    const row = await Role.findOne({ where });
    return row ? { ...row.get({ plain: true }), id: String(row.id) } : null;
  }

  /**
   * 新增自定义角色（唯一性校验 code / level）
   */
  async createRole({
    code,
    name,
    level,
    dataScope = 'SELF',
    description = '',
    isEnabled = true,
    sortOrder = 0
  }) {
    const conflict = await Role.findOne({
      where: { [Op.or]: [{ code }, { level }] }
    });
    if (conflict) {
      if (conflict.code === code) throw AppError.conflict('角色编码已存在');
      throw AppError.conflict('角色权限等级已被占用');
    }

    const row = await Role.create({
      code,
      name,
      level,
      dataScope,
      description,
      isBuiltin: false,
      isEnabled,
      sortOrder
    });
    return { ...row.get({ plain: true }), id: String(row.id) };
  }

  /**
   * 编辑角色（内置角色保护 code / level / isEnabled 不可破坏系统登录）
   */
  async updateRole(id, { code, name, level, dataScope, description, isEnabled, sortOrder }) {
    const existing = await Role.findByPk(String(id));
    if (!existing) throw AppError.notFound('角色不存在');

    if (existing.isBuiltin) {
      if (code !== undefined && code !== existing.code) {
        throw AppError.conflict('系统内置角色不允许修改编码');
      }
      if (level !== undefined && Number(level) !== Number(existing.level)) {
        throw AppError.conflict('系统内置角色不允许修改等级');
      }
      if (existing.code === 'super_admin' && isEnabled === false) {
        throw AppError.conflict('不能停用超级管理员角色');
      }
    }

    if (code !== undefined && code !== existing.code) {
      const dupCode = await Role.findOne({ where: { code, id: { [Op.ne]: String(id) } } });
      if (dupCode) throw AppError.conflict('角色编码已存在');
    }
    if (level !== undefined && Number(level) !== Number(existing.level)) {
      const dupLevel = await Role.findOne({ where: { level, id: { [Op.ne]: String(id) } } });
      if (dupLevel) throw AppError.conflict('角色权限等级已被占用');
    }

    const patch = {};
    if (code !== undefined) patch.code = code;
    if (name !== undefined) patch.name = name;
    if (level !== undefined) patch.level = level;
    if (dataScope !== undefined) patch.dataScope = dataScope;
    if (description !== undefined) patch.description = description;
    if (isEnabled !== undefined) patch.isEnabled = isEnabled;
    if (sortOrder !== undefined) patch.sortOrder = sortOrder;

    await existing.update(patch);
    return { ...existing.get({ plain: true }), id: String(existing.id) };
  }

  /**
   * 删除自定义角色（拦截内置与被用户引用的角色；事务内显式清理 role_routes）
   */
  async deleteRole(id) {
    const roleId = String(id);
    await withTransaction(async (transaction) => {
      const existing = await Role.findByPk(roleId, { transaction });
      if (!existing) throw AppError.notFound('角色不存在');
      if (existing.isBuiltin) throw AppError.conflict('系统内置角色不允许删除');

      const boundUserCount = await User.count({
        where: { roleId },
        paranoid: false,
        transaction
      });
      if (boundUserCount > 0) {
        throw AppError.conflict(`该角色下仍绑定 ${boundUserCount} 名用户，无法删除`);
      }

      await RoleRoute.destroy({ where: { roleId }, transaction });
      await existing.destroy({ transaction });
    });
    return true;
  }

  /**
   * 获取指定角色已授权的路由雪花 ID 列表
   */
  async getRoleRouteIds(roleId) {
    const existing = await Role.findByPk(String(roleId));
    if (!existing) throw AppError.notFound('角色不存在');

    const rows = await RoleRoute.findAll({
      attributes: ['routeId'],
      where: { roleId: String(roleId) }
    });
    return rows.map((row) => String(row.routeId));
  }

  /**
   * 在事务内全量替换某角色的路由/菜单授权（校验路由 ID 合法性，防止超管锁死自身核心管理页）
   */
  async replaceRoleRoutes(roleId, routeIds) {
    const normalizedRoleId = String(roleId);
    const uniqueRouteIds = [...new Set((routeIds || []).map(String))];

    return withTransaction(async (transaction) => {
      const existing = await Role.findByPk(normalizedRoleId, { transaction });
      if (!existing) throw AppError.notFound('角色不存在');

      if (uniqueRouteIds.length > 0) {
        const validRoutes = await Route.findAll({
          attributes: ['id', 'permissionCode'],
          where: { id: { [Op.in]: uniqueRouteIds } },
          transaction
        });
        if (validRoutes.length !== uniqueRouteIds.length) {
          throw AppError.badRequest('包含不存在的路由 ID');
        }

        // 防锁死保护：超级管理员必须保留角色权限与菜单路由入口
        if (existing.code === 'super_admin') {
          const codes = new Set(validRoutes.map((r) => r.permissionCode));
          if (!codes.has('admin:roles') || !codes.has('admin:routes')) {
            throw AppError.conflict('超级管理员必须保留「角色权限」与「菜单路由」菜单权限');
          }
        }
      } else if (existing.code === 'super_admin') {
        throw AppError.conflict('不能清空超级管理员的全部菜单权限');
      }

      await RoleRoute.destroy({ where: { roleId: normalizedRoleId }, transaction });

      if (uniqueRouteIds.length > 0) {
        await RoleRoute.bulkCreate(
          uniqueRouteIds.map((routeId) => ({ roleId: normalizedRoleId, routeId })),
          { transaction, ignoreDuplicates: true }
        );
      }

      return uniqueRouteIds;
    });
  }
}

module.exports = new RoleService();
