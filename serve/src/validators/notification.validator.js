/*
 * @Description: 站内通知 Joi 参数校验器
 */
const Joi = require('joi');

const listNotificationsQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(15),
  category: Joi.string()
    .valid('all', 'interaction', 'comment', 'like', 'favorite', 'dm', 'system')
    .default('all'),
  isRead: Joi.alternatives()
    .try(Joi.boolean(), Joi.number().valid(0, 1), Joi.string().valid('0', '1', 'true', 'false', ''))
    .optional()
});

const readAllNotificationsSchema = Joi.object({
  category: Joi.string()
    .valid('all', 'interaction', 'comment', 'like', 'favorite', 'system')
    .default('all')
});

module.exports = {
  listNotificationsQuerySchema,
  readAllNotificationsSchema
};
