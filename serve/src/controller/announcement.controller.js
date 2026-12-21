/*
 * @Description: 系统公告前后台控制器
 */
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const announcementService = require('../service/announcement.service');

class AnnouncementController {
  async active(ctx) {
    const res = await announcementService.getActiveAnnouncements(ctx.state.user?.userId || null);
    ctx.ok(res, '获取生效公告成功');
  }

  async listPublic(ctx) {
    const res = await announcementService.listPublicAnnouncements(
      ctx.query,
      ctx.state.user?.userId || null
    );
    ctx.ok(res, '获取系统公告列表成功');
  }

  async markRead(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('公告 ID 格式不合法');
    const res = await announcementService.markAsRead(id, ctx.state.user.userId);
    ctx.ok(res, '已记录公告已读');
  }

  async markAllRead(ctx) {
    const res = await announcementService.markAllAsRead(ctx.state.user.userId);
    ctx.ok(res, '已将全部公告标为已读');
  }

  async dismiss(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('公告 ID 格式不合法');
    const res = await announcementService.dismissAnnouncement(id, ctx.state.user.userId);
    ctx.ok(res, '已删除该系统公告');
  }

  async adminList(ctx) {
    const res = await announcementService.listAdminAnnouncements(ctx.query);
    ctx.ok(res, '获取公告管理列表成功');
  }

  async create(ctx) {
    const res = await announcementService.createAnnouncement(ctx.request.body, ctx.state.user);
    ctx.ok(res, '公告创建成功');
  }

  async update(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('公告 ID 格式不合法');
    const res = await announcementService.updateAnnouncement(id, ctx.request.body);
    ctx.ok(res, '公告更新成功');
  }

  async updateStatus(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('公告 ID 格式不合法');
    const res = await announcementService.updateStatus(id, ctx.request.body.status);
    ctx.ok(res, '公告状态已更新');
  }

  async remove(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('公告 ID 格式不合法');
    const res = await announcementService.deleteAnnouncement(id);
    ctx.ok(res, '公告已删除');
  }
}

module.exports = new AnnouncementController();
