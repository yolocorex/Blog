/*
 * @Description: 一对一用户私聊控制器
 */
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const dmService = require('../service/dm.service');

class DmController {
  async searchUsers(ctx) {
    const { keyword = '', limit = 10 } = ctx.query;
    const res = await dmService.searchUsersForDm(keyword, ctx.state.user.userId, limit);
    ctx.ok(res, '搜索用户成功');
  }

  async listConversations(ctx) {
    const res = await dmService.listConversations(ctx.state.user.userId);
    ctx.ok(res, '获取私聊会话列表成功');
  }

  async createConversation(ctx) {
    const { peerUserId } = ctx.request.body;
    const res = await dmService.getOrCreateConversation(ctx.state.user.userId, peerUserId);
    ctx.ok(res, '会话已就绪');
  }

  async listMessages(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('会话 ID 格式不合法');
    const res = await dmService.listMessages(id, ctx.state.user.userId, ctx.query);
    ctx.ok(res, '获取私聊记录成功');
  }

  async sendMessage(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('会话 ID 格式不合法');
    const res = await dmService.sendMessage(id, ctx.request.body.content, ctx.state.user);
    ctx.ok(res, '发送成功');
  }

  async deleteConversation(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('会话 ID 格式不合法');
    const res = await dmService.deleteConversation(id, ctx.state.user.userId);
    ctx.ok(res, '会话已删除');
  }

  async deleteMessage(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('消息 ID 格式不合法');
    const res = await dmService.deleteMessage(id, ctx.state.user.userId);
    ctx.ok(res, '消息已删除');
  }
}

module.exports = new DmController();
