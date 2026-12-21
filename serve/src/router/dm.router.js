/*
 * @Description: 一对一用户私聊 RESTful 路由（/api/v1/dm）
 */
const Router = require('koa-router');
const { auth } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { createRateLimiter } = require('../middleware/rateLimit.middleware');
const {
  searchUsersQuerySchema,
  createConversationSchema,
  listMessagesQuerySchema,
  sendMessageSchema
} = require('../validators/dm.validator');
const dmController = require('../controller/dm.controller');

const router = new Router({ prefix: '/api/v1/dm' });

const dmSendLimiter = createRateLimiter({
  prefix: 'rl:dm:send',
  windowSeconds: 60,
  max: 30
});

const dmUserSearchLimiter = createRateLimiter({
  prefix: 'rl:dm:user_search',
  windowSeconds: 60,
  max: 30
});

router.get(
  '/users/search',
  auth,
  dmUserSearchLimiter,
  joiValidate(searchUsersQuerySchema),
  dmController.searchUsers
);
router.get('/conversations', auth, dmController.listConversations);
router.post(
  '/conversations',
  auth,
  joiValidate(createConversationSchema),
  dmController.createConversation
);
router.get(
  '/conversations/:id/messages',
  auth,
  joiValidate(listMessagesQuerySchema),
  dmController.listMessages
);
router.post(
  '/conversations/:id/messages',
  auth,
  dmSendLimiter,
  joiValidate(sendMessageSchema),
  dmController.sendMessage
);
router.delete('/conversations/:id', auth, dmController.deleteConversation);
router.delete('/messages/:id', auth, dmController.deleteMessage);

module.exports = router;
