/*
 * @Description: 超级管理员动态菜单与路由配置路由（/api/v1/admin/routes）
 */
const Router = require('koa-router');

const { joiValidate } = require('../middleware/validator.middleware.js');
const {
  listRoutesSchema,
  createRouteSchema,
  updateRouteSchema,
  toggleRouteStatusSchema
} = require('../validators/route.validator.js');
const { auth, requireRole } = require('../middleware/auth.middleware.js');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  findAll,
  create,
  update,
  toggleStatus,
  remove
} = require('../controller/route.controller.js');

const router = new Router({ prefix: '/api/v1/admin/routes' });

router.get('/', auth, requireRole('super_admin'), joiValidate(listRoutesSchema), findAll);

router.post(
  '/',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'route',
    action: 'create',
    description: '创建动态页面路由',
    targetType: 'route'
  }),
  joiValidate(createRouteSchema),
  create
);

router.put(
  '/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'route',
    action: 'update',
    description: '编辑动态页面路由',
    targetType: 'route'
  }),
  joiValidate(updateRouteSchema),
  update
);

router.patch(
  '/:id/status',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'route',
    action: 'toggle_status',
    description: '切换动态路由启用状态',
    targetType: 'route'
  }),
  joiValidate(toggleRouteStatusSchema),
  toggleStatus
);

router.delete(
  '/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'route',
    action: 'delete',
    description: '删除动态页面路由',
    targetType: 'route'
  }),
  remove
);

module.exports = router;
