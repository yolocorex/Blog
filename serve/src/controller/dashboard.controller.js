/*
 * @Description: 后台管理仪表盘统计控制器（支持 7d/30d 时间范围、超管视角切换与强制刷新）
 */
const { getDashboardStats } = require('../service/dashboard.service');

class DashboardController {
  /**
   * 获取当前管理员的仪表盘聚合统计数据（GET /api/v1/admin/dashboard/stats）
   */
  async stats(ctx) {
    const userId = String(ctx.state.user.userId);
    const { range, view, refresh } = ctx.query || {};
    const res = await getDashboardStats(userId, ctx.state.user, {
      range: range === '30d' ? '30d' : '7d',
      view: view === 'self' ? 'self' : 'all',
      refresh: refresh === '1' || refresh === 'true'
    });
    ctx.ok(res, '获取统计数据成功');
  }
}

module.exports = new DashboardController();
