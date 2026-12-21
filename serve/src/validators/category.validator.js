/*
 * @Description: 文章分类管理参数校验规则
 */
const Joi = require('joi');
const { buildIdsArraySchema, buildDateRangeSchema } = require('./common.validator');

module.exports = {
  createCategorySchema: Joi.object({
    name: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': '分类名不能为空'
    }),
    slug: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': '路由标识不能为空'
    }),
    icon: Joi.string().max(64).allow(''),
    description: Joi.string().max(255).allow(''),
    sortOrder: Joi.number().integer().min(0).max(9999)
  }),

  getCategorySchema: Joi.object({
    name: Joi.string().allow(''),
    createDate: buildDateRangeSchema('createDate'),
    pageNum: Joi.number().integer().min(1),
    pageSize: Joi.number().integer().min(1).max(100)
  }),

  updateCategorySchema: Joi.object({
    name: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': '分类名不能为空'
    }),
    slug: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': '路由标识不能为空'
    }),
    icon: Joi.string().max(64).allow(''),
    description: Joi.string().max(255).allow(''),
    sortOrder: Joi.number().integer().min(0).max(9999)
  }),

  deleteCategorySchema: Joi.object({
    ids: buildIdsArraySchema('ids')
  })
};
