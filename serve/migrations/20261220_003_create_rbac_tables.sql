-- ============================================================================
-- Migration: 20261220_003_create_rbac_tables.sql
-- Purpose  : 升级企业级 RBAC（roles + role_routes + users.role_id + routes 权限节点），
--            全 64-bit 非自增雪花 ID、全库逻辑外键（禁用物理 FK）、ROW_FORMAT=DYNAMIC
-- ============================================================================

-- 1. 角色定义表
CREATE TABLE IF NOT EXISTS `roles` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '角色分布式雪花 ID（非自增）',
  `code` VARCHAR(32) NOT NULL COMMENT '角色唯一编码（如 super_admin / admin / user / guest）',
  `name` VARCHAR(64) NOT NULL COMMENT '角色中文名称',
  `level` TINYINT UNSIGNED NOT NULL DEFAULT 3 COMMENT '权限等级（数值越小权限越高，仅用于防越权与审计等级映射）',
  `data_scope` VARCHAR(16) NOT NULL DEFAULT 'SELF' COMMENT '默认数据范围：ALL 全量 / SELF 本人',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '角色说明',
  `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否系统内置角色（内置不可删除/改编码）',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '展示排序（越小越靠前）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_roles_code` (`code`),
  UNIQUE KEY `uk_roles_level` (`level`),
  INDEX `idx_roles_enabled_sort` (`is_enabled`, `sort_order`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC COMMENT='企业级 RBAC 角色定义表';

-- 2. 角色-路由/菜单关联表（N:N 逻辑外键，无物理 FOREIGN KEY）
CREATE TABLE IF NOT EXISTS `role_routes` (
  `role_id` BIGINT UNSIGNED NOT NULL COMMENT '角色雪花 ID（逻辑外键 roles.id）',
  `route_id` BIGINT UNSIGNED NOT NULL COMMENT '路由/菜单雪花 ID（逻辑外键 routes.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授权时间',
  PRIMARY KEY (`role_id`, `route_id`),
  INDEX `idx_role_routes_route_id` (`route_id`, `role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC COMMENT='角色与菜单路由权限关联表';

-- 3. 幂等初始化 4 个内置角色（ID 1~4 便于种子与存量数据平滑映射）
INSERT IGNORE INTO `roles`
  (`id`, `code`, `name`, `level`, `data_scope`, `description`, `is_builtin`, `is_enabled`, `sort_order`)
VALUES
  (1, 'super_admin', '超级管理员', 1, 'ALL', '拥有全站所有菜单、RBAC、字典、API 文档与审计日志权限', 1, 1, 1),
  (2, 'admin', '普通管理员', 2, 'SELF', '可进入后台管理仪表盘、本人文章与非内置标签', 1, 1, 2),
  (3, 'user', '普通用户', 3, 'SELF', '前台阅读、收藏与个人中心管理', 1, 1, 3),
  (4, 'guest', '游客', 4, 'SELF', '未登录访客默认可见的公开前台路由', 1, 1, 4);

-- 4. 升级 users 表：引入 role_id 作为角色唯一数据源（SSOT）
ALTER TABLE `users`
  ADD COLUMN `role_id` BIGINT UNSIGNED NOT NULL DEFAULT 3 COMMENT '角色雪花 ID（逻辑外键 roles.id）' AFTER `bio`,
  ADD INDEX `idx_users_role_id_deleted_created` (`role_id`, `deleted_at`, `created_at`);

-- 从旧 users.role 回填 users.role_id（1~3 原样映射到 roles.id 1~3）
UPDATE `users` SET `role_id` = `role` WHERE `role` IN (1, 2, 3, 4);

-- 移除旧冗余索引与 users.role 列（已完成单一数据源迁移）
ALTER TABLE `users`
  DROP INDEX `idx_users_role_deleted_created`,
  DROP COLUMN `role`;

-- 5. 升级 routes 表：增加权限编码、节点类型与内置保护位
ALTER TABLE `routes`
  ADD COLUMN `permission_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '权限唯一编码（如 admin:roles）' AFTER `component`,
  ADD COLUMN `node_type` VARCHAR(16) NOT NULL DEFAULT 'menu' COMMENT '节点类型：menu 菜单 / page 页面 / button 按钮权限' AFTER `meta`,
  ADD COLUMN `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否系统内置路由（内置不可删除）' AFTER `is_enabled`,
  ADD UNIQUE KEY `uk_routes_permission_code` (`permission_code`);

-- 注册新增 4 个后台管理菜单（id 19~22，其中 api-docs 严格仅授权 super_admin）
INSERT IGNORE INTO `routes`
  (`id`, `path`, `name`, `component`, `permission_code`, `category_id`, `meta`, `node_type`, `role`, `parent_id`, `sort_order`, `is_enabled`, `is_builtin`)
VALUES
  (19, 'roles', 'roles', 'Roles', 'admin:roles', NULL, '{"icon": "SafetyCertificateOutlined", "type": "admin", "title": "角色权限"}', 'menu', 1, NULL, 7, 1, 1),
  (20, 'routes', 'routes', 'Routes', 'admin:routes', NULL, '{"icon": "ApartmentOutlined", "type": "admin", "title": "菜单路由"}', 'menu', 1, NULL, 8, 1, 1),
  (21, 'dictionaries', 'dictionaries', 'Dictionaries', 'admin:dicts', NULL, '{"icon": "BookOutlined", "type": "admin", "title": "数据字典"}', 'menu', 1, NULL, 9, 1, 1),
  (22, 'api-docs', 'apiDocs', 'ApiDocs', 'admin:api-docs', NULL, '{"icon": "ApiOutlined", "type": "admin", "title": "接口文档"}', 'menu', 1, NULL, 10, 1, 1);

-- 为存量系统路由回填 permission_code 与 is_builtin
UPDATE `routes` SET `permission_code` = 'admin:dashboard', `is_builtin` = 1 WHERE `id` = 11;
UPDATE `routes` SET `permission_code` = 'admin:users', `is_builtin` = 1 WHERE `id` = 12;
UPDATE `routes` SET `permission_code` = 'admin:articles', `is_builtin` = 1 WHERE `id` = 13;
UPDATE `routes` SET `permission_code` = 'client:profile', `is_builtin` = 1 WHERE `id` = 14;
UPDATE `routes` SET `permission_code` = 'client:favorites', `is_builtin` = 1 WHERE `id` = 15;
UPDATE `routes` SET `permission_code` = 'admin:tags', `is_builtin` = 1 WHERE `id` = 16;
UPDATE `routes` SET `permission_code` = 'admin:categories', `is_builtin` = 1 WHERE `id` = 17;
UPDATE `routes` SET `permission_code` = 'admin:audit', `is_builtin` = 1 WHERE `id` = 18;
UPDATE `routes` SET `is_builtin` = 1 WHERE `id` IN (9, 10);

-- 6. 根据存量 routes.role 初始化 role_routes 关联（超管 1 全量、普管 2 含 <=2 路由、普通用户 3、游客 4）
INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 1, `id` FROM `routes`;

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 2, `id` FROM `routes` WHERE `role` >= 2;

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 3, `id` FROM `routes` WHERE `role` >= 3;

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`)
SELECT 4, `id` FROM `routes` WHERE `role` >= 4;

-- 确保 api-docs(22) 严格仅授予 super_admin(1)
DELETE FROM `role_routes` WHERE `route_id` = 22 AND `role_id` <> 1;

-- 7. 移除旧 routes.role 列与相关索引，替换为面向 RBAC 的启用排序索引
ALTER TABLE `routes`
  DROP INDEX `idx_routes_role_enabled_sort`,
  DROP COLUMN `role`,
  ADD INDEX `idx_routes_enabled_sort` (`is_enabled`, `parent_id`, `sort_order`, `id`);
