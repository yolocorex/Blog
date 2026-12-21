/*
 * @Description: 系统公告 Joi 参数校验器
 */
const Joi = require('joi');

const listAnnouncementsQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
  keyword: Joi.string().trim().max(100).allow('').optional(),
  level: Joi.string().valid('info', 'warning', 'important', '').optional(),
  status: Joi.alternatives()
    .try(Joi.number().valid(0, 1, 2), Joi.string().valid('0', '1', '2', ''))
    .optional()
});

const createAnnouncementSchema = Joi.object({
  title: Joi.string().trim().min(1).max(120).required().messages({
    'string.empty': '公告标题不能为空',
    'any.required': '公告标题不能为空'
  }),
  summary: Joi.string().trim().max(255).allow('').default(''),
  content: Joi.string().trim().min(1).max(10000).required().messages({
    'string.empty': '公告内容不能为空',
    'any.required': '公告内容不能为空'
  }),
  level: Joi.string().valid('info', 'warning', 'important').default('info'),
  displayMode: Joi.string().valid('banner', 'modal', 'both').default('banner'),
  isPinned: Joi.boolean().default(false),
  status: Joi.number().integer().valid(0, 1, 2).default(0),
  startsAt: Joi.date().iso().allow(null, '').optional(),
  expiresAt: Joi.date().iso().allow(null, '').optional()
});

const updateAnnouncementSchema = Joi.object({
  title: Joi.string().trim().min(1).max(120).optional(),
  summary: Joi.string().trim().max(255).allow('').optional(),
  content: Joi.string().trim().min(1).max(10000).optional(),
  level: Joi.string().valid('info', 'warning', 'important').optional(),
  displayMode: Joi.string().valid('banner', 'modal', 'both').optional(),
  isPinned: Joi.boolean().optional(),
  status: Joi.number().integer().valid(0, 1, 2).optional(),
  startsAt: Joi.date().iso().allow(null, '').optional(),
  expiresAt: Joi.date().iso().allow(null, '').optional()
}).min(1);

const updateAnnouncementStatusSchema = Joi.object({
  status: Joi.number().integer().valid(0, 1, 2).required()
});

module.exports = {
  listAnnouncementsQuerySchema,
  createAnnouncementSchema,
  updateAnnouncementSchema,
  updateAnnouncementStatusSchema
};
