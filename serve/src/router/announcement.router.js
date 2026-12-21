/*
 * @Description: 系统公告 RESTful 路由（前台展示 + 超管后台管理）
 */
const Router = require('koa-router');
const { auth, optionalAuth, requireRole } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  listAnnouncementsQuerySchema,
  createAnnouncementSchema,
  updateAnnouncementSchema,
  updateAnnouncementStatusSchema
} = require('../validators/announcement.validator');
const announcementController = require('../controller/announcement.controller');

const router = new Router({ prefix: '/api/v1' });

// 前台公告查询与已读回执
router.get('/announcements/active', optionalAuth, announcementController.active);
router.get(
  '/announcements',
  optionalAuth,
  joiValidate(listAnnouncementsQuerySchema),
  announcementController.listPublic
);
router.post('/announcements/read-all', auth, announcementController.markAllRead);
router.post('/announcements/:id/read', auth, announcementController.markRead);
router.delete('/announcements/:id/dismiss', auth, announcementController.dismiss);

// 后台系统公告管理（仅超管可见与操作）
router.get(
  '/admin/announcements',
  auth,
  requireRole('super_admin'),
  joiValidate(listAnnouncementsQuerySchema),
  announcementController.adminList
);
router.post(
  '/admin/announcements',
  auth,
  requireRole('super_admin'),
  joiValidate(createAnnouncementSchema),
  auditLog({
    module: 'announcement',
    action: 'create',
    targetType: 'announcement',
    description: '新建系统公告'
  }),
  announcementController.create
);
router.put(
  '/admin/announcements/:id',
  auth,
  requireRole('super_admin'),
  joiValidate(updateAnnouncementSchema),
  auditLog({
    module: 'announcement',
    action: 'update',
    targetType: 'announcement',
    description: '编辑系统公告'
  }),
  announcementController.update
);
router.patch(
  '/admin/announcements/:id/status',
  auth,
  requireRole('super_admin'),
  joiValidate(updateAnnouncementStatusSchema),
  auditLog({
    module: 'announcement',
    action: 'update_status',
    targetType: 'announcement',
    description: '发布/下线系统公告'
  }),
  announcementController.updateStatus
);
router.delete(
  '/admin/announcements/:id',
  auth,
  requireRole('super_admin'),
  auditLog({
    module: 'announcement',
    action: 'delete',
    targetType: 'announcement',
    description: '删除系统公告'
  }),
  announcementController.remove
);

module.exports = router;
