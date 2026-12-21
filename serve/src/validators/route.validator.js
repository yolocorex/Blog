/*
 * @Description: 动态页面路由与菜单树（最多三级）参数校验规则
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const metaSchema = Joi.object({
  title: Joi.string().trim().min(1).max(64).required(),
  icon: Joi.string().allow('').max(64).optional(),
  type: Joi.string().valid('category', 'header', 'normal', 'admin').required(),
  categoryId: entityIdSchema.allow(null).optional()
});

module.exports = {
  listRoutesSchema: Joi.object({
    keyword: Joi.string().allow('').max(64),
    type: Joi.string().valid('category', 'header', 'normal', 'admin', ''),
    isEnabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().allow('')
    ),
    asTree: Joi.alternatives().try(Joi.boolean(), Joi.string().valid('true', 'false'))
  }),

  createRouteSchema: Joi.object({
    path: Joi.string().trim().min(1).max(128).required(),
    name: Joi.string().trim().min(1).max(64).required(),
    component: Joi.string().trim().min(1).max(64).default('Directory'),
    permissionCode: Joi.string().trim().max(64).allow('', null).optional(),
    parentId: entityIdSchema.allow(null, '').optional(),
    categoryId: entityIdSchema.allow(null, '').optional(),
    nodeType: Joi.string().valid('directory', 'menu', 'page', 'button').default('menu'),
    sortOrder: Joi.number().integer().min(0).max(9999).default(0),
    isEnabled: Joi.boolean().default(true),
    meta: metaSchema.required(),
    grantRoleIds: Joi.array().items(entityIdSchema).optional()
  }),

  updateRouteSchema: Joi.object({
    path: Joi.string().trim().min(1).max(128),
    name: Joi.string().trim().min(1).max(64),
    component: Joi.string().trim().min(1).max(64),
    permissionCode: Joi.string().trim().max(64).allow('', null),
    parentId: entityIdSchema.allow(null, ''),
    nodeType: Joi.string().valid('directory', 'menu', 'page', 'button'),
    sortOrder: Joi.number().integer().min(0).max(9999),
    isEnabled: Joi.boolean(),
    meta: metaSchema
  }).min(1),

  toggleRouteStatusSchema: Joi.object({
    isEnabled: Joi.boolean().required()
  })
};
