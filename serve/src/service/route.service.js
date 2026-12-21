/*
 * @Description: 动态路由与菜单权限领域服务（RBAC role_routes、前后台统一树结构、最多三级深度与防环强校验）
 */
const { Op } = require('sequelize');
const { route: Route, role: Role, roleRoute: RoleRoute } = require('../model/index');
const { withTransaction } = require('../common/transaction');
const { AppError } = require('../common/AppError');

/** 菜单树最大允许层级（1 级根 -> 2 级子 -> 3 级孙） */
const MAX_ROUTE_DEPTH = 3;

const ROUTE_ATTRIBUTES = [
  'id',
  'path',
  'name',
  'component',
  'permissionCode',
  'categoryId',
  'meta',
  'nodeType',
  'parentId',
  'sortOrder',
  'isEnabled',
  'isBuiltin',
  'createdAt',
  'updatedAt'
];

/**
 * 将扁平路由数组组装为父子树结构（安全防御孤儿父节点）
 */
function buildRouteTree(flatRoutes) {
  const nodeMap = new Map();
  const roots = [];

  for (const item of flatRoutes) {
    nodeMap.set(String(item.id), { ...item, children: [] });
  }

  for (const node of nodeMap.values()) {
    const parentId = node.parentId ? String(node.parentId) : null;
    if (parentId && parentId !== String(node.id) && nodeMap.has(parentId)) {
      nodeMap.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  const pruneEmptyChildren = (list) =>
    list.map((node) => {
      if (node.children.length === 0) {
        const { children: _unused, ...rest } = node;
        return rest;
      }
      return { ...node, children: pruneEmptyChildren(node.children) };
    });

  return pruneEmptyChildren(roots);
}

/**
 * 在保留父子层级结构前提下筛选路由节点（供 listRoutes(asTree=true) 与单测共用）：
 * - 命中任意子/孙节点时自动保留其完整祖先目录链；
 * - 命中目录节点且无下级关键字限定冲突时，连同其同类型下级子树一并保留，方便查看完整目录结构。
 */
function filterRoutesPreservingTree(allNodes, { type, isEnabled, keyword } = {}) {
  const baseNodes = type ? allNodes.filter((item) => item.meta?.type === type) : allNodes;
  const hasEnabledFilter = isEnabled !== undefined && isEnabled !== '';
  const targetEnabled = hasEnabledFilter
    ? isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1
    : null;
  const kw = keyword ? String(keyword).trim().toLowerCase() : '';

  if (!hasEnabledFilter && !kw) {
    return baseNodes;
  }

  const byId = new Map();
  const childrenById = new Map();
  for (const node of baseNodes) {
    const id = String(node.id);
    const pid = node.parentId ? String(node.parentId) : null;
    byId.set(id, node);
    if (pid) {
      if (!childrenById.has(pid)) childrenById.set(pid, []);
      childrenById.get(pid).push(id);
    }
  }

  const matchedIds = new Set();
  for (const node of baseNodes) {
    const okEnabled = !hasEnabledFilter || Boolean(node.isEnabled) === targetEnabled;
    const okKeyword =
      !kw ||
      [node.path, node.name, node.permissionCode || '', node.meta?.title || '']
        .join(' ')
        .toLowerCase()
        .includes(kw);
    if (okEnabled && okKeyword) {
      matchedIds.add(String(node.id));
    }
  }

  const keepIds = new Set(matchedIds);
  // 向上补齐祖先目录链，确保命中的 2/3 级子菜单始终挂在正确父目录下
  for (const id of matchedIds) {
    let cursor = byId.get(id)?.parentId ? String(byId.get(id).parentId) : null;
    const guard = new Set([id]);
    while (cursor && byId.has(cursor) && !guard.has(cursor)) {
      guard.add(cursor);
      keepIds.add(cursor);
      cursor = byId.get(cursor)?.parentId ? String(byId.get(cursor).parentId) : null;
    }
  }

  // 若仅按关键词搜索且命中目录/父节点，顺带保留其下属子节点便于查看完整分支
  if (kw && !hasEnabledFilter) {
    const addDescendants = (pid, guard = new Set()) => {
      if (guard.has(pid)) return;
      guard.add(pid);
      for (const cid of childrenById.get(pid) || []) {
        keepIds.add(cid);
        addDescendants(cid, guard);
      }
    };
    for (const id of matchedIds) {
      if ((childrenById.get(id) || []).length > 0) {
        addDescendants(id);
      }
    }
  }

  return baseNodes.filter((node) => keepIds.has(String(node.id)));
}

/**
 * 纯函数校验树层级深度与防环（供 createRoute / updateRoute 与单元测试共用）
 *
 * @param {object} params 校验参数
 * @param {Array<{ id: string, parentId: string | null }>} params.allNodes 全量扁平节点
 * @param {string | null} params.targetParentId 目标父节点 ID（顶级传 null）
 * @param {string | null} [params.movingNodeId=null] 正在移动的节点 ID（新建传 null）
 * @param {number} [params.maxDepth=MAX_ROUTE_DEPTH] 最大允许深度（默认 3）
 */
function validateRouteHierarchy({
  allNodes,
  targetParentId,
  movingNodeId = null,
  maxDepth = MAX_ROUTE_DEPTH
}) {
  if (!targetParentId) return;

  const parentIdStr = String(targetParentId);
  const movingIdStr = movingNodeId ? String(movingNodeId) : null;

  if (movingIdStr && parentIdStr === movingIdStr) {
    throw AppError.conflict('父级菜单不能指向自身');
  }

  const parentById = new Map();
  const childrenById = new Map();
  for (const node of allNodes) {
    const id = String(node.id);
    const pid = node.parentId ? String(node.parentId) : null;
    parentById.set(id, pid);
    if (pid) {
      if (!childrenById.has(pid)) childrenById.set(pid, []);
      childrenById.get(pid).push(id);
    }
  }

  if (!parentById.has(parentIdStr)) {
    throw AppError.notFound('指定的父级菜单不存在');
  }

  // 1. 沿目标父链上溯：检查是否存在环（包含把父节点挂到自己的子孙节点下）并计算父节点所处层级
  let parentDepth = 0;
  let cursor = parentIdStr;
  const visited = new Set();
  while (cursor) {
    if (visited.has(cursor)) {
      throw AppError.conflict('菜单层级存在循环引用');
    }
    if (movingIdStr && cursor === movingIdStr) {
      throw AppError.conflict('父级菜单不能选择当前菜单的子孙节点');
    }
    visited.add(cursor);
    parentDepth += 1;
    cursor = parentById.get(cursor) || null;
  }

  // 2. 计算当前节点自身携带的最大子树高度（叶子节点高度为 1）
  const calcSubtreeHeight = (nodeId, guard = new Set()) => {
    if (guard.has(nodeId)) return 1;
    guard.add(nodeId);
    const kids = childrenById.get(nodeId) || [];
    if (kids.length === 0) return 1;
    let maxChild = 0;
    for (const kid of kids) {
      maxChild = Math.max(maxChild, calcSubtreeHeight(kid, new Set(guard)));
    }
    return 1 + maxChild;
  };

  const subtreeHeight = movingIdStr ? calcSubtreeHeight(movingIdStr) : 1;
  if (parentDepth + subtreeHeight > maxDepth) {
    throw AppError.business(
      `菜单层级最多支持 ${maxDepth} 级（当前组合将达到 ${parentDepth + subtreeHeight} 级）`
    );
  }
}

class RouteService {
  /**
   * 创建动态路由记录（校验最多三级深度；同一事务内写入 role_routes 关联）
   */
  async createRoute(
    {
      path,
      name,
      component = 'Directory',
      permissionCode = null,
      categoryId = null,
      meta,
      nodeType = 'menu',
      parentId = null,
      sortOrder = 0,
      isEnabled = true,
      isBuiltin = false,
      grantRoleIds = null
    },
    transaction
  ) {
    const runCreate = async (tx) => {
      const normalizedPerm = permissionCode ? String(permissionCode).trim() : null;
      const dupOr = [{ path }, { name }];
      if (normalizedPerm) dupOr.push({ permissionCode: normalizedPerm });
      const dup = await Route.findOne({ where: { [Op.or]: dupOr }, transaction: tx });
      if (dup) {
        if (dup.path === path) throw AppError.conflict('路由 path 已存在');
        if (dup.name === name) throw AppError.conflict('路由 name 已存在');
        throw AppError.conflict('权限编码 permissionCode 已存在');
      }

      const normalizedParentId = parentId ? String(parentId) : null;
      if (normalizedParentId) {
        const allNodes = await Route.findAll({
          attributes: ['id', 'parentId', 'meta'],
          transaction: tx
        });
        const parentRow = allNodes.find((n) => String(n.id) === normalizedParentId);
        if (!parentRow) throw AppError.notFound('指定的父级菜单不存在');
        if (parentRow.meta?.type && meta?.type && parentRow.meta.type !== meta.type) {
          throw AppError.business('子菜单的路由类型必须与父级菜单保持一致');
        }
        validateRouteHierarchy({
          allNodes: allNodes.map((n) => ({
            id: String(n.id),
            parentId: n.parentId ? String(n.parentId) : null
          })),
          targetParentId: normalizedParentId,
          movingNodeId: null
        });
      }

      const resolvedComponent = nodeType === 'directory' ? 'Directory' : component;

      const res = await Route.create(
        {
          path,
          name,
          component: resolvedComponent,
          permissionCode: normalizedPerm,
          categoryId: categoryId ? String(categoryId) : null,
          meta,
          nodeType,
          parentId: normalizedParentId,
          sortOrder,
          isEnabled,
          isBuiltin
        },
        { transaction: tx }
      );
      const plain = { ...res.get({ plain: true }), id: String(res.id) };

      let targetRoleIds = Array.isArray(grantRoleIds) ? grantRoleIds.map(String) : null;
      if (!targetRoleIds) {
        if (meta?.type === 'category' || meta?.type === 'header') {
          const allRoles = await Role.findAll({ attributes: ['id'], transaction: tx });
          targetRoleIds = allRoles.map((r) => String(r.id));
        } else {
          const superAdmin = await Role.findOne({
            attributes: ['id'],
            where: { code: 'super_admin' },
            transaction: tx
          });
          targetRoleIds = superAdmin ? [String(superAdmin.id)] : ['1'];
        }
      }

      if (targetRoleIds.length > 0) {
        await RoleRoute.bulkCreate(
          [...new Set(targetRoleIds)].map((roleId) => ({ roleId, routeId: plain.id })),
          { transaction: tx, ignoreDuplicates: true }
        );
      }

      return plain;
    };

    return transaction ? runCreate(transaction) : withTransaction(runCreate);
  }

  /**
   * 按角色 ID 从 RBAC role_routes 关联表查询所有启用动态路由，并自动补齐已授权子菜单的启用祖先目录节点
   */
  async getRoutes({ roleId, roleCode }) {
    let targetRoleId = roleId ? String(roleId) : null;
    if (!targetRoleId && roleCode) {
      const roleRow = await Role.findOne({
        attributes: ['id'],
        where: { code: String(roleCode), isEnabled: true }
      });
      targetRoleId = roleRow ? String(roleRow.id) : null;
    }
    if (!targetRoleId) return [];

    const links = await RoleRoute.findAll({
      attributes: ['routeId'],
      where: { roleId: targetRoleId }
    });
    const grantedIds = new Set(links.map((l) => String(l.routeId)));
    if (grantedIds.size === 0) return [];

    const allEnabled = await Route.findAll({
      attributes: [
        'id',
        'path',
        'name',
        'component',
        'permissionCode',
        'categoryId',
        'meta',
        'nodeType',
        'parentId',
        'sortOrder'
      ],
      where: { isEnabled: true },
      order: [
        ['parentId', 'ASC'],
        ['sortOrder', 'ASC'],
        ['id', 'ASC']
      ]
    });

    const enabledMap = new Map();
    for (const r of allEnabled) {
      const plain = r.get({ plain: true });
      enabledMap.set(String(plain.id), {
        ...plain,
        id: String(plain.id),
        categoryId: plain.categoryId ? String(plain.categoryId) : null,
        parentId: plain.parentId ? String(plain.parentId) : null
      });
    }

    // 自动补齐已授权节点的启用祖先目录（并过滤父目录已停用的孤儿子节点）
    const finalIds = new Set();
    for (const id of grantedIds) {
      if (!enabledMap.has(id)) continue;
      const chain = [];
      let cursor = id;
      let broken = false;
      let depthGuard = 0;
      while (cursor && depthGuard < MAX_ROUTE_DEPTH + 2) {
        const node = enabledMap.get(cursor);
        if (!node) {
          broken = true;
          break;
        }
        chain.push(cursor);
        cursor = node.parentId;
        depthGuard += 1;
      }
      if (!broken) {
        for (const cid of chain) finalIds.add(cid);
      }
    }

    return [...enabledMap.values()].filter((item) => finalIds.has(item.id));
  }

  /**
   * 后台管理查询全部路由（支持关键词、类型、状态筛选与 1~3 级树形返回）
   */
  async listRoutes({ keyword, type, isEnabled, asTree = false } = {}) {
    const rows = await Route.findAll({
      attributes: ROUTE_ATTRIBUTES,
      order: [
        ['parentId', 'ASC'],
        ['sortOrder', 'ASC'],
        ['id', 'ASC']
      ]
    });

    let list = rows.map((row) => {
      const plain = row.get({ plain: true });
      return {
        ...plain,
        id: String(plain.id),
        categoryId: plain.categoryId ? String(plain.categoryId) : null,
        parentId: plain.parentId ? String(plain.parentId) : null
      };
    });

    if (asTree) {
      const treeFiltered = filterRoutesPreservingTree(list, { type, isEnabled, keyword });
      return buildRouteTree(treeFiltered);
    }

    if (type) {
      list = list.filter((item) => item.meta?.type === type);
    }

    if (isEnabled !== undefined && isEnabled !== '') {
      const targetEnabled = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;
      list = list.filter((item) => Boolean(item.isEnabled) === targetEnabled);
    }

    if (keyword) {
      const kw = String(keyword).trim().toLowerCase();
      if (kw) {
        list = list.filter((item) =>
          [item.path, item.name, item.permissionCode || '', item.meta?.title || '']
            .join(' ')
            .toLowerCase()
            .includes(kw)
        );
      }
    }

    return list;
  }

  /**
   * 按主键 ID 或显式索引列 categoryId 更新路由记录（含防环与最多三级层级强校验）
   */
  async updateRoute(
    {
      id,
      categoryId,
      path,
      name,
      component,
      permissionCode,
      meta,
      nodeType,
      parentId,
      sortOrder,
      isEnabled
    },
    transaction
  ) {
    const whereOpt = id ? { id: String(id) } : { categoryId: String(categoryId) };
    const existing = await Route.findOne({
      where: whereOpt,
      ...(transaction ? { transaction } : {})
    });
    if (!existing) {
      if (id) throw AppError.notFound('路由不存在');
      return false;
    }

    const currentId = String(existing.id);

    if (path !== undefined && path !== existing.path) {
      const dup = await Route.findOne({
        where: { path, id: { [Op.ne]: currentId } },
        ...(transaction ? { transaction } : {})
      });
      if (dup) throw AppError.conflict('路由 path 已存在');
    }
    if (name !== undefined && name !== existing.name) {
      const dup = await Route.findOne({
        where: { name, id: { [Op.ne]: currentId } },
        ...(transaction ? { transaction } : {})
      });
      if (dup) throw AppError.conflict('路由 name 已存在');
    }
    if (permissionCode !== undefined && permissionCode !== existing.permissionCode) {
      const normalizedPerm = permissionCode ? String(permissionCode).trim() : null;
      if (normalizedPerm) {
        const dup = await Route.findOne({
          where: { permissionCode: normalizedPerm, id: { [Op.ne]: currentId } },
          ...(transaction ? { transaction } : {})
        });
        if (dup) throw AppError.conflict('权限编码 permissionCode 已存在');
      }
    }

    if (parentId !== undefined) {
      const nextParentId = parentId ? String(parentId) : null;
      if (nextParentId) {
        const allNodes = await Route.findAll({
          attributes: ['id', 'parentId', 'meta'],
          ...(transaction ? { transaction } : {})
        });
        const parentRow = allNodes.find((n) => String(n.id) === nextParentId);
        if (!parentRow) throw AppError.notFound('指定的父级菜单不存在');
        const nextType = meta?.type || existing.meta?.type;
        if (parentRow.meta?.type && nextType && parentRow.meta.type !== nextType) {
          throw AppError.business('子菜单的路由类型必须与父级菜单保持一致');
        }
        validateRouteHierarchy({
          allNodes: allNodes.map((n) => ({
            id: String(n.id),
            parentId: n.parentId ? String(n.parentId) : null
          })),
          targetParentId: nextParentId,
          movingNodeId: currentId
        });
      }
    }

    const newRoute = {};
    if (path !== undefined) newRoute.path = path;
    if (name !== undefined) newRoute.name = name;
    if (nodeType !== undefined) newRoute.nodeType = nodeType;
    if (component !== undefined) {
      newRoute.component =
        (nodeType || existing.nodeType) === 'directory' ? 'Directory' : component;
    } else if (nodeType === 'directory') {
      newRoute.component = 'Directory';
    }
    if (permissionCode !== undefined) {
      newRoute.permissionCode = permissionCode ? String(permissionCode).trim() : null;
    }
    if (meta !== undefined) newRoute.meta = meta;
    if (parentId !== undefined) newRoute.parentId = parentId ? String(parentId) : null;
    if (sortOrder !== undefined) newRoute.sortOrder = sortOrder;
    if (isEnabled !== undefined) {
      if (
        existing.permissionCode &&
        ['admin:roles', 'admin:routes'].includes(existing.permissionCode) &&
        isEnabled === false
      ) {
        throw AppError.conflict('不能停用核心权限配置菜单');
      }
      newRoute.isEnabled = isEnabled;
    }

    const res = await Route.update(newRoute, {
      where: { id: currentId },
      ...(transaction ? { transaction } : {})
    });

    return res[0] > 0;
  }

  /**
   * 按主键 ID 或关联 categoryIds 批量删除路由（事务内显式清理 role_routes；单删拦截内置与子级）
   */
  async deleteRoute({ id, categoryIds }, transaction) {
    const runDelete = async (tx) => {
      if (id) {
        const routeId = String(id);
        const existing = await Route.findByPk(routeId, { transaction: tx });
        if (!existing) throw AppError.notFound('路由不存在');
        if (existing.isBuiltin) throw AppError.conflict('系统内置路由不允许删除');
        if (existing.categoryId) {
          throw AppError.conflict('分类联动路由请前往「分类管理」删除');
        }
        const childCount = await Route.count({ where: { parentId: routeId }, transaction: tx });
        if (childCount > 0) {
          throw AppError.conflict('该菜单下存在子菜单，请先删除或移出子菜单');
        }

        await RoleRoute.destroy({ where: { routeId }, transaction: tx });
        await existing.destroy({ transaction: tx });
        return true;
      }

      if (!Array.isArray(categoryIds) || categoryIds.length === 0) return false;
      const targets = await Route.findAll({
        attributes: ['id'],
        where: { categoryId: { [Op.in]: categoryIds.map(String) } },
        transaction: tx
      });
      const routeIds = targets.map((t) => String(t.id));
      if (routeIds.length === 0) return false;

      await RoleRoute.destroy({ where: { routeId: { [Op.in]: routeIds } }, transaction: tx });
      const res = await Route.destroy({
        where: { id: { [Op.in]: routeIds } },
        transaction: tx
      });
      return res > 0;
    };

    return transaction ? runDelete(transaction) : withTransaction(runDelete);
  }
}

const service = new RouteService();
service.MAX_ROUTE_DEPTH = MAX_ROUTE_DEPTH;
service.buildRouteTree = buildRouteTree;
service.filterRoutesPreservingTree = filterRoutesPreservingTree;
service.validateRouteHierarchy = validateRouteHierarchy;

module.exports = service;
