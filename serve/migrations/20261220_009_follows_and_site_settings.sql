-- ============================================================================
-- Migration: 20261220_009_follows_and_site_settings.sql
-- Purpose  : 1) 新建 user_follows 用户关注关系表（64-bit 雪花 ID、唯一关注对、双向覆盖索引）
--            2) 新建 site_settings 全站配置表（托管全站主题色 theme_accent 等超管配置）
--            3) 幂等注册仅授权 super_admin 的后台路由 routes.id = 25（外观配置）
--            4) 补充 notification_type 字典项 7（关注用户）
-- Note     : 全库零物理 FOREIGN KEY，ROW_FORMAT=DYNAMIC
-- ============================================================================

-- 1. 用户关注关系表
CREATE TABLE IF NOT EXISTS `user_follows` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '关注记录雪花 ID（非自增）',
  `follower_id` BIGINT UNSIGNED NOT NULL COMMENT '关注发起人雪花 ID（逻辑外键 users.id）',
  `following_id` BIGINT UNSIGNED NOT NULL COMMENT '被关注人雪花 ID（逻辑外键 users.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '关注时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_follow_pair` (`follower_id`, `following_id`),
  KEY `idx_user_follows_following` (`following_id`, `created_at`),
  KEY `idx_user_follows_follower` (`follower_id`, `created_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户关注关系表';

-- 2. 全站配置键值表（仅超管可修改）
CREATE TABLE IF NOT EXISTS `site_settings` (
  `setting_key` VARCHAR(64) NOT NULL COMMENT '配置唯一键（如 theme_accent）',
  `setting_value` VARCHAR(512) NOT NULL COMMENT '配置值',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '配置说明',
  `updated_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '最后修改人雪花 ID（逻辑外键 users.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='全站系统配置表';

INSERT IGNORE INTO `site_settings` (`setting_key`, `setting_value`, `description`)
VALUES ('theme_accent', 'pine', '全站主题主色预设（pine / amber / iris / ocean）');

-- 3. 注册仅超级管理员可见的后台「外观配置」菜单（routes.id = 25）
INSERT IGNORE INTO `routes`
  (`id`, `path`, `name`, `component`, `permission_code`, `category_id`, `meta`, `node_type`, `parent_id`, `sort_order`, `is_enabled`, `is_builtin`, `created_at`, `updated_at`)
VALUES
  (25, 'site-settings', 'siteSettings', 'SiteSettings', 'admin:site-settings', NULL, '{"icon": "BgColorsOutlined", "type": "admin", "title": "外观配置"}', 'menu', NULL, 11, 1, 1, NOW(), NOW());

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`) VALUES (1, 25);
DELETE FROM `role_routes` WHERE `route_id` = 25 AND `role_id` <> 1;

-- 4. 补充数据字典：通知类型 7 = 关注用户
INSERT IGNORE INTO `dict_items` (`id`, `dict_type_id`, `label`, `value`, `color`, `sort_order`, `is_default`, `is_enabled`)
VALUES (43, 8, '关注用户', '7', 'green', 7, 0, 1);
