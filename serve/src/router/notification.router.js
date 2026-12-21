/*
 * @Description: 站内消息通知 RESTful 路由（/api/v1/notifications）
 */
const Router = require('koa-router');
const { auth } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const {
  listNotificationsQuerySchema,
  readAllNotificationsSchema
} = require('../validators/notification.validator');
const notificationController = require('../controller/notification.controller');

const router = new Router({ prefix: '/api/v1/notifications' });

router.get('/', auth, joiValidate(listNotificationsQuerySchema), notificationController.list);
router.get('/unread-summary', auth, notificationController.unreadSummary);
router.patch(
  '/read-all',
  auth,
  joiValidate(readAllNotificationsSchema),
  notificationController.markAllRead
);
router.patch('/:id/read', auth, notificationController.markRead);
router.delete('/:id', auth, notificationController.remove);

module.exports = router;
