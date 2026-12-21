/*
 * @Description: 超级管理员操作审计日志路由（/api/v1/admin/operation-logs）
 */
const Router = require('koa-router');

const { auth, hadAdminPermission } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  getOperationLogsSchema,
  pruneOperationLogsSchema
} = require('../validators/operationLog.validator');
const { findAll, findById, prune } = require('../controller/operationLog.controller');

const router = new Router({ prefix: '/api/v1/admin/operation-logs' });

// 分页检索操作日志（仅超管可访问）
router.get('/', auth, hadAdminPermission(1), joiValidate(getOperationLogsSchema), findAll);

// 按天清理历史审计日志（清理动作自身强制入审计日志）
router.delete(
  '/prune',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'audit',
    action: 'prune',
    description: '清理历史操作审计日志',
    targetType: 'operation_log'
  }),
  joiValidate(pruneOperationLogsSchema),
  prune
);

// 查询单条操作日志详情
router.get('/:id', auth, hadAdminPermission(1), findById);

module.exports = router;
