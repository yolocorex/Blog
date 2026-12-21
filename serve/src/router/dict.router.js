/*
 * @Description: 数据字典路由（公开只读 /api/v1/dicts* + 超管管理 /api/v1/admin/dict-*）
 */
const Router = require('koa-router');

const { auth, requireRole } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  batchDictSchema,
  listDictTypesSchema,
  createDictTypeSchema,
  updateDictTypeSchema,
  listDictItemsSchema,
  createDictItemSchema,
  updateDictItemSchema
} = require('../validators/dict.validator');
const {
  getByCode,
  getBatch,
  findTypes,
  createType,
  updateType,
  removeType,
  findItems,
  createItem,
  updateItem,
  removeItem
} = require('../controller/dict.controller');

const router = new Router({ prefix: '/api/v1' });

// 公开/登录态只读字典接口
router.get('/dicts', joiValidate(batchDictSchema), getBatch);
router.get('/dicts/:code', getByCode);

// 超管字典类型维护
router.get(
  '/admin/dict-types',
  auth,
  requireRole('super_admin'),
  joiValidate(listDictTypesSchema),
  findTypes
);
router.post(
  '/admin/dict-types',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'create_type',
    description: '新增字典类型',
    targetType: 'dict_type'
  }),
  joiValidate(createDictTypeSchema),
  createType
);
router.put(
  '/admin/dict-types/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'update_type',
    description: '更新字典类型',
    targetType: 'dict_type'
  }),
  joiValidate(updateDictTypeSchema),
  updateType
);
router.delete(
  '/admin/dict-types/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'delete_type',
    description: '删除字典类型',
    targetType: 'dict_type'
  }),
  removeType
);

// 超管字典明细项维护
router.get(
  '/admin/dict-items',
  auth,
  requireRole('super_admin'),
  joiValidate(listDictItemsSchema),
  findItems
);
router.post(
  '/admin/dict-items',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'create_item',
    description: '新增字典项',
    targetType: 'dict_item'
  }),
  joiValidate(createDictItemSchema),
  createItem
);
router.put(
  '/admin/dict-items/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'update_item',
    description: '更新字典项',
    targetType: 'dict_item'
  }),
  joiValidate(updateDictItemSchema),
  updateItem
);
router.delete(
  '/admin/dict-items/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'dict',
    action: 'delete_item',
    description: '删除字典项',
    targetType: 'dict_item'
  }),
  removeItem
);

module.exports = router;
