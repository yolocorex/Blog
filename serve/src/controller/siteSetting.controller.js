/*
 * @Description: 全站系统配置控制器（公开读取 + 超管专属修改主题色与发文审核开关）
 */
const siteSettingService = require('../service/siteSetting.service');

class SiteSettingController {
  async getPublicConfig(ctx) {
    const data = await siteSettingService.getPublicSiteConfig();
    ctx.ok(data, '获取站点配置成功');
  }

  async updateAdminConfig(ctx) {
    const { themeAccent, articleReviewEnabled } = ctx.request.body;
    const data = await siteSettingService.updateSiteConfig(
      { themeAccent, articleReviewEnabled },
      ctx.state.user?.userId
    );
    ctx.ok(data, '全站配置已保存并生效');
  }
}

module.exports = new SiteSettingController();
