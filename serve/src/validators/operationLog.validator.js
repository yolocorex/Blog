/*
 * @Description: 操作审计日志查询与归档清理参数校验规则
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const dateTextSchema = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/)
  .messages({
    'string.pattern.base': '时间格式必须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss'
  });

/** 分页筛选查询操作日志（GET /api/v1/admin/operation-logs） */
const getOperationLogsSchema = Joi.object({
  pageNum: Joi.number().integer().min(1).messages({
    'number.base': 'pageNum 必须为整数',
    'number.min': 'pageNum 最小为 1'
  }),
  pageSize: Joi.number().integer().min(1).max(100).messages({
    'number.base': 'pageSize 必须为整数',
    'number.min': 'pageSize 最小为 1',
    'number.max': 'pageSize 最大不能超过 100'
  }),
  module: Joi.string().trim().max(32).allow('', null),
  action: Joi.string().trim().max(64).allow('', null),
  status: Joi.alternatives().try(Joi.number().valid(0, 1), Joi.string().valid('0', '1', '')),
  operatorId: entityIdSchema.allow('', null),
  requestId: Joi.string().trim().max(64).allow('', null),
  keyword: Joi.string().trim().max(64).allow('', null),
  startDate: dateTextSchema.allow('', null),
  endDate: dateTextSchema.allow('', null)
});

/** 按保留天数清理历史操作日志（DELETE /api/v1/admin/operation-logs/prune，强制至少保留 30 天） */
const pruneOperationLogsSchema = Joi.object({
  beforeDays: Joi.number().integer().min(30).max(3650).required().messages({
    'number.base': 'beforeDays 必须为整数',
    'number.min': '审计日志最少保留 30 天',
    'number.max': 'beforeDays 不能超过 3650 天',
    'any.required': 'beforeDays 不能为空'
  })
});

module.exports = {
  getOperationLogsSchema,
  pruneOperationLogsSchema
};
