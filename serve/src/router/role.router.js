/*
 * @Description: 超级管理员 RBAC 角色权限管理路由（/api/v1/admin/roles）
 */
const Router = require('koa-router');

const { auth, requireRole } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  listRolesSchema,
  createRoleSchema,
  updateRoleSchema,
  replaceRoleRoutesSchema
} = require('../validators/role.validator');
const {
  findAll,
  options,
  findById,
  create,
  update,
  remove,
  getRoutes,
  updateRoutes
} = require('../controller/role.controller');

const router = new Router({ prefix: '/api/v1/admin/roles' });

router.get('/', auth, requireRole('super_admin'), joiValidate(listRolesSchema), findAll);
router.get('/options', auth, requireRole('super_admin'), options);
router.get('/:id', auth, requireRole('super_admin'), findById);

router.post(
  '/',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'role',
    action: 'create',
    description: '新增自定义角色',
    targetType: 'role'
  }),
  joiValidate(createRoleSchema),
  create
);

router.put(
  '/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'role',
    action: 'update',
    description: '更新角色信息',
    targetType: 'role'
  }),
  joiValidate(updateRoleSchema),
  update
);

router.delete(
  '/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'role',
    action: 'delete',
    description: '删除自定义角色',
    targetType: 'role'
  }),
  remove
);

router.get('/:id/routes', auth, requireRole('super_admin'), getRoutes);

router.put(
  '/:id/routes',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'role',
    action: 'assign_routes',
    description: '配置角色菜单路由权限',
    targetType: 'role'
  }),
  joiValidate(replaceRoleRoutesSchema),
  updateRoutes
);

module.exports = router;
