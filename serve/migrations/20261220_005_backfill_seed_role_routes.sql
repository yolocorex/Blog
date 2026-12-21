-- ============================================================================
-- Migration: 20261220_005_backfill_seed_role_routes.sql
-- Purpose  : 修复 db:reset 先迁移后导入种子导致的 1~17 路由未绑定 role_routes 问题，
--            并将后台 Dashboard(11) 菜单标题统一更新为「首页」
-- ============================================================================

-- 1. 将后台 Dashboard 菜单更新为「首页」（若存在）
UPDATE `routes`
SET `meta` = '{"icon": "HomeOutlined", "type": "admin", "title": "首页"}',
    `permission_code` = 'admin:dashboard',
    `is_builtin` = 1
WHERE `id` = 11;

-- 2. 为已存在于 routes 表中的基础种子路由（1~22）幂等补齐默认角色授权
INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 1, `id` FROM `routes` WHERE `id` BETWEEN 1 AND 22;

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 2, `id` FROM `routes` WHERE `id` IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16);

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 3, `id` FROM `routes` WHERE `id` IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 15);

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 4, `id` FROM `routes` WHERE `id` IN (1, 2, 3, 4, 5, 6, 7, 8, 10);

-- 确保接口文档(22)严格仅超管(1)可见
DELETE FROM `role_routes` WHERE `route_id` = 22 AND `role_id` <> 1;
