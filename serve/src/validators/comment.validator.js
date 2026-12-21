/*
 * @Description: 评论系统 Joi 参数校验器（文章评论列表、子评论分页、发表评论、置顶、后台审核）
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const listArticleCommentsQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
  sort: Joi.string().valid('hot', 'latest').default('hot')
});

const listRepliesQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10)
});

const createCommentSchema = Joi.object({
  content: Joi.string().trim().max(500).allow('').default('').messages({
    'string.max': '评论内容不能超过 500 字'
  }),
  images: Joi.array()
    .items(
      Joi.string()
        .trim()
        .max(500)
        .pattern(/^https?:\/\/.+/i)
        .messages({ 'string.pattern.base': '评论图片地址格式不合法' })
    )
    .max(3)
    .default([])
    .messages({
      'array.max': '单条评论最多上传 3 张图片'
    }),
  rootCommentId: entityIdSchema.allow(null, '').optional(),
  parentId: entityIdSchema.allow(null, '').optional(),
  replyToUserId: entityIdSchema.allow(null, '').optional()
})
  .custom((value, helpers) => {
    const hasText = Boolean(value.content && String(value.content).trim().length > 0);
    const hasImages = Array.isArray(value.images) && value.images.length > 0;
    if (!hasText && !hasImages) {
      return helpers.error('any.custom', { message: '评论内容和图片不能同时为空' });
    }
    return value;
  }, 'non-empty comment validation')
  .messages({
    'any.custom': '评论内容和图片不能同时为空'
  });

const pinCommentSchema = Joi.object({
  isTop: Joi.boolean().required()
});

const adminListCommentsQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(15),
  keyword: Joi.string().trim().max(100).allow('').optional(),
  articleId: entityIdSchema.allow(null, '').optional(),
  status: Joi.alternatives()
    .try(Joi.number().valid(0, 1), Joi.string().valid('0', '1', ''))
    .optional(),
  isTop: Joi.alternatives()
    .try(Joi.boolean(), Joi.string().valid('true', 'false', ''))
    .optional()
});

const adminCommentStatusSchema = Joi.object({
  status: Joi.number().integer().valid(0, 1).required()
});

module.exports = {
  listArticleCommentsQuerySchema,
  listRepliesQuerySchema,
  createCommentSchema,
  pinCommentSchema,
  adminListCommentsQuerySchema,
  adminCommentStatusSchema
};
