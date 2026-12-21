/*
 * @Description: 文章标签管理参数校验规则
 */
const Joi = require('joi');
const { buildIdsArraySchema, buildDateRangeSchema } = require('./common.validator');

module.exports = {
  createTagSchema: Joi.object({
    name: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': '标签名不能为空'
    })
  }),

  getTagsSchema: Joi.object({
    name: Joi.string().allow(''),
    createDate: buildDateRangeSchema('createDate'),
    isBuiltin: Joi.number().integer().valid(0, 1),
    pageNum: Joi.number().integer().min(1),
    pageSize: Joi.number().integer().min(1).max(100)
  }),

  updateTagSchema: Joi.object({
    name: Joi.string().trim().min(1).max(64).required().messages({
      'string.empty': 'name不能为空'
    })
  }),

  deleteTagSchema: Joi.object({
    ids: buildIdsArraySchema('ids')
  })
};
