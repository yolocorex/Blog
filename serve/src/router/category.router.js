/*
 * @Description: 文章分类管理路由（/api/v1/categories）
 */
const Router = require('koa-router');

const {
  createCategorySchema,
  getCategorySchema,
  updateCategorySchema,
  deleteCategorySchema
} = require('../validators/category.validator.js');

const { auth, hadAdminPermission } = require('../middleware/auth.middleware.js');
const { joiValidate } = require('../middleware/validator.middleware.js');
const { verifyName, verifySlug } = require('../middleware/category.middleware.js');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  findAll,
  create,
  getTagsByCategory,
  update,
  removeById,
  remove
} = require('../controller/category.controller');

const router = new Router({ prefix: '/api/v1/categories' });

// 查询分类列表
router.get('/', joiValidate(getCategorySchema), findAll);

// 创建分类（事务同步 routes.category_id）
router.post(
  '/',
  auth,
  hadAdminPermission(2),
  auditLog({
    module: 'category',
    action: 'create',
    description: '创建文章分类',
    targetType: 'category'
  }),
  joiValidate(createCategorySchema),
  verifyName,
  verifySlug,
  create
);

// 批量删除分类
router.post(
  '/batch-delete',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'category',
    action: 'batch_delete',
    description: '批量删除文章分类',
    targetType: 'category'
  }),
  joiValidate(deleteCategorySchema),
  remove
);

// 查询分类下关联的全部标签
router.get('/:id/tags', getTagsByCategory);

// 修改单个分类
router.put(
  '/:id',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'category',
    action: 'update',
    description: '更新文章分类',
    targetType: 'category'
  }),
  joiValidate(updateCategorySchema),
  update
);

// 删除单个分类
router.delete(
  '/:id',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'category',
    action: 'delete',
    description: '删除单条文章分类',
    targetType: 'category'
  }),
  removeById
);

module.exports = router;
