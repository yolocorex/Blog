/*
 * @Description: 一对一用户私聊 Joi 参数校验器
 */
const Joi = require('joi');
const { entityIdSchema } = require('./common.validator');

const searchUsersQuerySchema = Joi.object({
  keyword: Joi.string().trim().max(64).allow('').default(''),
  limit: Joi.number().integer().min(1).max(20).default(10)
});

const createConversationSchema = Joi.object({
  peerUserId: entityIdSchema.required()
});

const listMessagesQuerySchema = Joi.object({
  pageNum: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(20),
  beforeId: entityIdSchema.optional()
});

const sendMessageSchema = Joi.object({
  content: Joi.string().trim().min(1).max(1000).required().messages({
    'string.empty': '私聊消息不能为空',
    'string.max': '单条消息不能超过 1000 字',
    'any.required': '私聊消息不能为空'
  })
});

module.exports = {
  searchUsersQuerySchema,
  createConversationSchema,
  listMessagesQuerySchema,
  sendMessageSchema
};
