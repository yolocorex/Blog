/*
 * @Description: 数据字典类型与字典项参数校验规则
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const dictCodeRule = Joi.string()
  .trim()
  .pattern(/^[a-z][a-z0-9_]{1,63}$/)
  .messages({
    'string.pattern.base': '字典编码仅支持小写字母、数字和下划线，且以字母开头（2~64位）'
  });

module.exports = {
  batchDictSchema: Joi.object({
    codes: Joi.string().trim().min(1).max(512).required()
  }),

  listDictTypesSchema: Joi.object({
    keyword: Joi.string().allow('').max(64),
    isEnabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().allow('')
    )
  }),

  createDictTypeSchema: Joi.object({
    code: dictCodeRule.required(),
    name: Joi.string().trim().min(1).max(64).required(),
    description: Joi.string().max(255).allow('').default(''),
    isEnabled: Joi.boolean().default(true),
    sortOrder: Joi.number().integer().min(0).max(9999).default(10)
  }),

  updateDictTypeSchema: Joi.object({
    code: dictCodeRule,
    name: Joi.string().trim().min(1).max(64),
    description: Joi.string().max(255).allow(''),
    isEnabled: Joi.boolean(),
    sortOrder: Joi.number().integer().min(0).max(9999)
  }).min(1),

  listDictItemsSchema: Joi.object({
    dictTypeId: entityIdSchema.allow(''),
    keyword: Joi.string().allow('').max(64),
    isEnabled: Joi.alternatives().try(
      Joi.boolean(),
      Joi.number().valid(0, 1),
      Joi.string().allow('')
    )
  }),

  createDictItemSchema: Joi.object({
    dictTypeId: entityIdSchema.required(),
    label: Joi.string().trim().min(1).max(64).required(),
    value: Joi.string().trim().min(1).max(64).required(),
    color: Joi.string().trim().max(32).default('default'),
    isDefault: Joi.boolean().default(false),
    isEnabled: Joi.boolean().default(true),
    sortOrder: Joi.number().integer().min(0).max(9999).default(0),
    remark: Joi.string().max(255).allow('').default('')
  }),

  updateDictItemSchema: Joi.object({
    label: Joi.string().trim().min(1).max(64),
    value: Joi.string().trim().min(1).max(64),
    color: Joi.string().trim().max(32),
    isDefault: Joi.boolean(),
    isEnabled: Joi.boolean(),
    sortOrder: Joi.number().integer().min(0).max(9999),
    remark: Joi.string().max(255).allow('')
  }).min(1)
};
