/*
 * @Description: 文章标签管理路由（/api/v1/tags）
 */
const Router = require('koa-router');

const {
  createTagSchema,
  getTagsSchema,
  updateTagSchema,
  deleteTagSchema
} = require('../validators/tag.validator.js');

const {
  auth,
  hadAdminPermission,
  checkTagPermission
} = require('../middleware/auth.middleware.js');
const { joiValidate } = require('../middleware/validator.middleware.js');
const { auditLog } = require('../middleware/operationLog.middleware');
const { findAll, create, update, removeById, remove } = require('../controller/tag.controller');
const { verifyTag } = require('../middleware/tag.middleware.js');

const router = new Router({ prefix: '/api/v1/tags' });

// 获取标签列表
router.get('/', joiValidate(getTagsSchema), findAll);

// 创建标签
router.post(
  '/',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'tag',
    action: 'create',
    description: '创建文章标签',
    targetType: 'tag'
  }),
  joiValidate(createTagSchema),
  verifyTag,
  create
);

// 批量删除标签
router.post(
  '/batch-delete',
  auth,
  auditLog({
    module: 'tag',
    action: 'batch_delete',
    description: '批量删除文章标签',
    targetType: 'tag'
  }),
  joiValidate(deleteTagSchema),
  checkTagPermission,
  remove
);

// 修改单个标签
router.put(
  '/:id',
  auth,
  auditLog({
    module: 'tag',
    action: 'update',
    description: '更新文章标签',
    targetType: 'tag'
  }),
  joiValidate(updateTagSchema),
  verifyTag,
  checkTagPermission,
  update
);

// 删除单个标签
router.delete(
  '/:id',
  auth,
  auditLog({
    module: 'tag',
    action: 'delete',
    description: '删除单条文章标签',
    targetType: 'tag'
  }),
  checkTagPermission,
  removeById
);

module.exports = router;
