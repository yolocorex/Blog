/*
 * @Description: 站内消息通知控制器
 */
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const notificationService = require('../service/notification.service');

class NotificationController {
  async list(ctx) {
    const res = await notificationService.listNotifications(ctx.state.user.userId, ctx.query);
    ctx.ok(res, '获取站内通知成功');
  }

  async unreadSummary(ctx) {
    const res = await notificationService.getUnreadSummary(ctx.state.user.userId);
    ctx.ok(res, '获取未读汇总成功');
  }

  async markRead(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('通知 ID 格式不合法');
    const summary = await notificationService.markAsRead(ctx.state.user.userId, id);
    ctx.ok(summary, '已标记为已读');
  }

  async markAllRead(ctx) {
    const { category = 'all' } = ctx.request.body || {};
    const summary = await notificationService.markAllAsRead(ctx.state.user.userId, category);
    ctx.ok(summary, '已全部标记为已读');
  }

  async remove(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('通知 ID 格式不合法');
    const res = await notificationService.deleteNotification(ctx.state.user.userId, id);
    ctx.ok(res, '通知已删除');
  }
}

module.exports = new NotificationController();
