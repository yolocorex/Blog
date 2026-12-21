/*
 * @Description: 文章阅读、后台查询、创建/编辑/导入与导出参数校验规则
 */
const Joi = require('joi');
const {
  entityIdSchema,
  optionalFilterIdSchema,
  buildIdsArraySchema,
  buildDateRangeSchema
} = require('./common.validator');

const articleTitleRule = Joi.string()
  .pattern(/^.{4,50}$/)
  .required()
  .messages({
    'string.pattern.base': '文章标题长度应在4-50个字符之间'
  });

const articleSummaryRule = Joi.string()
  .pattern(/^.{16,150}$/)
  .required()
  .messages({
    'string.pattern.base': '文章摘要长度应在16-150个字符之间'
  });

const articleTagIdsRule = Joi.array().items(entityIdSchema).min(1).max(5).required().messages({
  'array.base': 'tagIds 必须是数组',
  'array.min': 'tagIds 至少包含一个元素',
  'array.max': 'tagIds 最多选择 5 个标签',
  'any.required': 'tagIds 不能为空'
});

module.exports = {
  articleMaintenanceSchema: Joi.object({
    categoryId: entityIdSchema.required(),
    title: articleTitleRule,
    summary: articleSummaryRule,
    tagIds: articleTagIdsRule,
    content: Joi.string(),
    status: Joi.number().integer().valid(0, 1, 2, 3, 4),
    isTop: Joi.boolean()
  }),

  getHotArticlesSchema: Joi.object({
    pageNum: Joi.number().integer().min(1),
    pageSize: Joi.number().integer().min(1).max(50)
  }),

  getPaginationArticlesSchema: Joi.object({
    pageNum: Joi.number().integer().min(1),
    pageSize: Joi.number().integer().min(1).max(100),
    keyword: Joi.string().allow(''),
    tagId: optionalFilterIdSchema,
    categoryId: optionalFilterIdSchema,
    sort: Joi.string().valid('new', 'hot'),
    publishTimeRange: buildDateRangeSchema('publishTimeRange'),
    author: Joi.string().allow(''),
    status: Joi.number().integer().valid(0, 1, 2, 3, 4),
    isTop: Joi.alternatives().try(Joi.boolean(), Joi.number().integer().valid(0, 1))
  }),

  getLoadMoreArticlesSchema: Joi.object({
    keyword: Joi.string().allow(''),
    tagId: optionalFilterIdSchema,
    categoryId: optionalFilterIdSchema,
    sort: Joi.string().valid('new', 'hot'),
    lastId: optionalFilterIdSchema,
    lastSortValue: Joi.string().allow(''),
    limit: Joi.number().integer().min(1).max(50)
  }),

  deleteArticlesSchema: Joi.object({
    ids: buildIdsArraySchema('ids')
  }),

  importArticleSchema: Joi.object({
    title: articleTitleRule,
    summary: articleSummaryRule,
    categoryId: entityIdSchema.required(),
    tagIds: articleTagIdsRule,
    status: Joi.number().integer().valid(0, 1, 2, 3, 4),
    isTop: Joi.boolean()
  }),

  createArticleSchema: Joi.object({
    title: articleTitleRule,
    summary: articleSummaryRule,
    content: Joi.string().required().messages({
      'string.empty': '文章内容不能为空'
    }),
    categoryId: entityIdSchema.required(),
    tagIds: articleTagIdsRule,
    status: Joi.number().integer().valid(0, 1, 2, 3, 4),
    isTop: Joi.boolean()
  }),

  outputArticlesSchema: Joi.object({
    ids: Joi.string()
      .allow('')
      .pattern(/^[1-9]\d{0,19}(,[1-9]\d{0,19})*$/)
      .message('ids 必须是逗号分隔的合法 ID 字符串')
  }),

  reviewArticleSchema: Joi.object({
    action: Joi.string().valid('approve', 'reject').required().messages({
      'any.only': '审核动作仅支持 approve 或 reject',
      'any.required': '审核动作不能为空'
    }),
    remark: Joi.string()
      .trim()
      .max(500)
      .when('action', {
        is: 'reject',
        then: Joi.string().trim().min(2).max(500).required().messages({
          'string.empty': '驳回文章时必须填写驳回原因',
          'string.min': '驳回原因至少 2 个字符',
          'any.required': '驳回文章时必须填写驳回原因'
        }),
        otherwise: Joi.string().trim().allow('', null).max(500).optional()
      })
  })
};
