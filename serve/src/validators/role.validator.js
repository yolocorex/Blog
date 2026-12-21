/*
 * @Description: 企业级 RBAC 角色权限参数校验规则
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const roleCodeRule = Joi.string()
  .trim()
  .pattern(/^[a-z][a-z0-9_]{1,31}$/)
  .messages({
    'string.pattern.base': '角色编码仅支持小写字母、数字和下划线，且以字母开头（2~32位）'
  });

module.exports = {
  listRolesSchema: Joi.object({
    keyword: Joi.string().allow('').max(64),
    isEnabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().allow('')
    )
  }),

  createRoleSchema: Joi.object({
    code: roleCodeRule.required(),
    name: Joi.string().trim().min(1).max(64).required(),
    level: Joi.number().integer().min(1).max(99).required(),
    dataScope: Joi.string().valid('ALL', 'SELF').default('SELF'),
    description: Joi.string().max(255).allow('').default(''),
    isEnabled: Joi.boolean().default(true),
    sortOrder: Joi.number().integer().min(0).max(9999).default(10)
  }),

  updateRoleSchema: Joi.object({
    code: roleCodeRule,
    name: Joi.string().trim().min(1).max(64),
    level: Joi.number().integer().min(1).max(99),
    dataScope: Joi.string().valid('ALL', 'SELF'),
    description: Joi.string().max(255).allow(''),
    isEnabled: Joi.boolean(),
    sortOrder: Joi.number().integer().min(0).max(9999)
  }).min(1),

  replaceRoleRoutesSchema: Joi.object({
    routeIds: Joi.array().items(entityIdSchema).max(500).required()
  })
};
