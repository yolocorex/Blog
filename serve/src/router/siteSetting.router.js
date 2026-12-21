/*
 * @Description: 全站外观配置路由（GET 公开读 + PUT 仅 super_admin 可改）
 */
const Router = require('koa-router');
const Joi = require('joi');
const { auth, requireRole } = require('../middleware/auth.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const { VALID_THEME_ACCENTS } = require('../service/siteSetting.service');
const siteSettingController = require('../controller/siteSetting.controller');

const updateSiteSettingsSchema = Joi.object({
  themeAccent: Joi.string()
    .valid(...VALID_THEME_ACCENTS)
    .messages({
      'any.only': '主题色必须是 pine / amber / iris / ocean 之一'
    }),
  articleReviewEnabled: Joi.boolean()
}).or('themeAccent', 'articleReviewEnabled');

const router = new Router({ prefix: '/api/v1' });

router.get('/site/config', siteSettingController.getPublicConfig);

router.put(
  '/admin/site-settings',
  auth,
  requireRole('super_admin'),
  joiValidate(updateSiteSettingsSchema),
  auditLog({
    module: 'system',
    action: 'update_site_settings',
    description: '更新全站外观主题色配置',
    targetType: 'site_setting'
  }),
  siteSettingController.updateAdminConfig
);

module.exports = router;
