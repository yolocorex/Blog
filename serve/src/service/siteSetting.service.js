/*
 * @Description: 全站外观与系统配置服务（Redis 缓存 + 超管更新 + 主题色与文章审核开关）
 */
const { Op } = require('sequelize');
const { siteSetting: SiteSetting } = require('../model/index');
const { redisClient } = require('../db/redis');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

const VALID_THEME_ACCENTS = Object.freeze(['pine', 'amber', 'iris', 'ocean']);
const DEFAULT_THEME_ACCENT = 'pine';
const DEFAULT_ARTICLE_REVIEW_ENABLED = true;
const SITE_CONFIG_CACHE_KEY = 'site:settings:public';
const SITE_CONFIG_CACHE_TTL_SEC = 300;

class SiteSettingService {
  /**
   * 获取全站公开配置（优先命中 Redis 缓存）
   */
  async getPublicSiteConfig() {
    try {
      if (redisClient && redisClient.isOpen) {
        const cached = await redisClient.get(SITE_CONFIG_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed.articleReviewEnabled === 'boolean') {
            return parsed;
          }
        }
      }
    } catch (err) {
      logger.warn({ err: err?.message }, 'site_config_cache_read_failed');
    }

    const rows = await SiteSetting.findAll({
      where: {
        settingKey: { [Op.in]: ['theme_accent', 'article_review_enabled'] }
      },
      raw: true
    });
    const map = new Map(rows.map((r) => [r.settingKey, r.settingValue]));

    const rawAccent = map.get('theme_accent') || DEFAULT_THEME_ACCENT;
    const themeAccent = VALID_THEME_ACCENTS.includes(rawAccent) ? rawAccent : DEFAULT_THEME_ACCENT;
    const rawReview = map.get('article_review_enabled');
    const articleReviewEnabled =
      rawReview === undefined ? DEFAULT_ARTICLE_REVIEW_ENABLED : rawReview !== 'false';

    const config = { themeAccent, articleReviewEnabled };
    try {
      if (redisClient && redisClient.isOpen) {
        await redisClient.set(SITE_CONFIG_CACHE_KEY, JSON.stringify(config), {
          EX: SITE_CONFIG_CACHE_TTL_SEC
        });
      }
    } catch (err) {
      logger.warn({ err: err?.message }, 'site_config_cache_write_failed');
    }

    return config;
  }

  /**
   * 快捷读取当前是否开启非超管发文审核机制
   */
  async isArticleReviewEnabled() {
    const config = await this.getPublicSiteConfig();
    return Boolean(config.articleReviewEnabled);
  }

  /**
   * 超管更新全站配置（支持单独或组合更新 themeAccent 与 articleReviewEnabled）
   */
  async updateSiteConfig({ themeAccent, articleReviewEnabled }, operatorId) {
    const current = await this.getPublicSiteConfig();
    const nextAccent = themeAccent !== undefined ? themeAccent : current.themeAccent;
    const nextReviewEnabled =
      articleReviewEnabled !== undefined
        ? Boolean(articleReviewEnabled)
        : current.articleReviewEnabled;

    if (!VALID_THEME_ACCENTS.includes(nextAccent)) {
      throw AppError.badRequest('不支持的主题色预设');
    }

    const updatedBy = operatorId ? String(operatorId) : null;

    if (themeAccent !== undefined) {
      await SiteSetting.upsert({
        settingKey: 'theme_accent',
        settingValue: nextAccent,
        description: '全站主题主色预设（pine / amber / iris / ocean）',
        updatedBy
      });
    }

    if (articleReviewEnabled !== undefined) {
      await SiteSetting.upsert({
        settingKey: 'article_review_enabled',
        settingValue: nextReviewEnabled ? 'true' : 'false',
        description: '是否开启非超管用户发布/编辑文章先审后发机制（true / false）',
        updatedBy
      });
    }

    const nextConfig = {
      themeAccent: nextAccent,
      articleReviewEnabled: nextReviewEnabled
    };
    try {
      if (redisClient && redisClient.isOpen) {
        await redisClient.set(SITE_CONFIG_CACHE_KEY, JSON.stringify(nextConfig), {
          EX: SITE_CONFIG_CACHE_TTL_SEC
        });
      }
    } catch (err) {
      logger.warn({ err: err?.message }, 'site_config_cache_update_failed');
    }

    return nextConfig;
  }
}

const siteSettingService = new SiteSettingService();
siteSettingService.VALID_THEME_ACCENTS = VALID_THEME_ACCENTS;
siteSettingService.DEFAULT_THEME_ACCENT = DEFAULT_THEME_ACCENT;

module.exports = siteSettingService;
