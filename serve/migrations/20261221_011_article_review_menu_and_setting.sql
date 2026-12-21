-- ============================================================================
-- Migration: 20261221_011_article_review_menu_and_setting.sql
-- Purpose  : 1) site_settings 表新增 article_review_enabled 全站发文审核开关（默认开启）
--            2) 幂等注册仅授权 super_admin 的后台「文章审核」菜单路由（routes.id = 26）
-- Note     : 全库零物理 FOREIGN KEY，ROW_FORMAT=DYNAMIC
-- ============================================================================

INSERT IGNORE INTO `site_settings` (`setting_key`, `setting_value`, `description`)
VALUES ('article_review_enabled', 'true', '是否开启非超管用户发布/编辑文章先审后发机制（true / false）');

INSERT IGNORE INTO `routes`
  (`id`, `path`, `name`, `component`, `permission_code`, `category_id`, `meta`, `node_type`, `parent_id`, `sort_order`, `is_enabled`, `is_builtin`, `created_at`, `updated_at`)
VALUES
  (26, 'article-reviews', 'articleReviews', 'ArticleReviews', 'admin:article-reviews', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "文章审核"}', 'menu', NULL, 4, 1, 1, NOW(), NOW());

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`) VALUES (1, 26);
DELETE FROM `role_routes` WHERE `route_id` = 26 AND `role_id` <> 1;
