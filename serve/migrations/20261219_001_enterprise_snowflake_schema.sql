-- ============================================================================
-- Migration: 20261219_001_enterprise_snowflake_schema.sql
-- Description:
--   企业级博客 9 张核心表标准建表 DDL：
--   1. 全表禁止 AUTO_INCREMENT，统一 64-bit Snowflake BIGINT UNSIGNED 分布式主键；
--   2. 全表采用「逻辑外键 + 关联列索引」，禁用物理 FOREIGN KEY（避免锁放大、死锁与在线 DDL 阻塞），
--      级联清理由应用层 Service 在同一事务内显式完成；
--   3. created_at / updated_at 统一 DEFAULT CURRENT_TIMESTAMP（updated_at 含 ON UPDATE），兼容手工写入；
--   4. 显式 ROW_FORMAT=DYNAMIC，MEDIUMTEXT / JSON 大字段走溢出页，保护主聚簇页。
-- Target Engine: MySQL 8.0+ / InnoDB / utf8mb4_unicode_ci
-- ============================================================================

SET NAMES utf8mb4;

-- 1. 用户表（软删除 + 雪花主键 + 角色/删除态复合索引）
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '用户分布式雪花 ID（非自增防遍历）',
  `username` VARCHAR(64) NOT NULL COMMENT '用户名（唯一）',
  `email` VARCHAR(128) NOT NULL COMMENT '绑定邮箱（唯一）',
  `password` VARCHAR(255) NOT NULL COMMENT 'bcrypt 密码哈希',
  `avatar` VARCHAR(500) NULL DEFAULT NULL COMMENT '用户头像 CDN 地址',
  `bio` VARCHAR(255) NULL DEFAULT NULL COMMENT '个人简介（扩展字段）',
  `role` TINYINT UNSIGNED NOT NULL DEFAULT 3 COMMENT '角色权限：1 超管 / 2 普管 / 3 普通用户',
  `banned` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否禁言',
  `last_login_at` DATETIME NULL DEFAULT NULL COMMENT '最近登录时间',
  `last_login_ip` VARCHAR(64) NULL DEFAULT NULL COMMENT '最近登录 IP（安全审计）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted_at` DATETIME NULL DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_username` (`username`),
  UNIQUE KEY `uk_users_email` (`email`),
  KEY `idx_users_role_deleted_created` (`role`, `deleted_at`, `created_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

-- 2. 分类表（雪花主键 + 排序权重 + 简介）
CREATE TABLE IF NOT EXISTS `categories` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '分类分布式雪花 ID（非自增）',
  `name` VARCHAR(64) NOT NULL COMMENT '分类名称（唯一）',
  `slug` VARCHAR(64) NOT NULL COMMENT '前端路由标识（唯一）',
  `icon` VARCHAR(64) NOT NULL COMMENT '分类图标标识',
  `description` VARCHAR(255) NULL DEFAULT NULL COMMENT '分类简介描述',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序权重（数值越小越靠前）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_categories_name` (`name`),
  UNIQUE KEY `uk_categories_slug` (`slug`),
  KEY `idx_categories_sort` (`sort_order`, `id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章分类表';

-- 3. 标签表（雪花主键 + 内置标识索引）
CREATE TABLE IF NOT EXISTS `tags` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '标签分布式雪花 ID（非自增）',
  `name` VARCHAR(64) NOT NULL COMMENT '标签名称（唯一）',
  `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否系统内置标签',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tags_name` (`name`),
  KEY `idx_tags_builtin_created` (`is_builtin`, `created_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章标签表';

-- 4. 文章表（雪花主键 + 状态/置顶/发布时间/字数 + 6 组高频复合索引）
--    user_id / category_id 为逻辑外键：用户删除走软删除，分类删除由 Service 事务内置空
CREATE TABLE IF NOT EXISTS `articles` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '文章分布式雪花 ID（非自增防遍历）',
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '文章作者雪花 ID（逻辑外键 users.id）',
  `category_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '文章分类雪花 ID（逻辑外键 categories.id）',
  `title` VARCHAR(120) NOT NULL COMMENT '文章标题',
  `summary` VARCHAR(500) NOT NULL COMMENT '文章摘要',
  `content` MEDIUMTEXT NOT NULL COMMENT '文章 Markdown 正文（列表查询严禁 SELECT）',
  `cover_image` VARCHAR(500) NULL DEFAULT NULL COMMENT '文章封面图 CDN 地址',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '文章状态：0 草稿 / 1 已发布 / 2 已归档',
  `is_top` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否置顶展示',
  `published_at` DATETIME NULL DEFAULT NULL COMMENT '正式发布时间',
  `word_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '正文统计字数',
  `view_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '累计浏览量',
  `favorite_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '累计收藏量',
  `comment_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '累计评论量',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_articles_user_title` (`user_id`, `title`),
  KEY `idx_articles_status_created` (`status`, `created_at`, `id`),
  KEY `idx_articles_status_top_created` (`status`, `is_top`, `created_at`, `id`),
  KEY `idx_articles_status_view` (`status`, `view_count`, `id`),
  KEY `idx_articles_category_created` (`category_id`, `status`, `created_at`, `id`),
  KEY `idx_articles_user_created` (`user_id`, `created_at`, `id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章表';

-- 5. 文章-标签关联表（复合主键 + 反向覆盖索引；删除文章/标签时由 Service 事务内清理）
CREATE TABLE IF NOT EXISTS `article_tags` (
  `article_id` BIGINT UNSIGNED NOT NULL COMMENT '文章雪花 ID（逻辑外键 articles.id）',
  `tag_id` BIGINT UNSIGNED NOT NULL COMMENT '标签雪花 ID（逻辑外键 tags.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`article_id`, `tag_id`),
  KEY `idx_article_tags_tag_article` (`tag_id`, `article_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章标签关联表';

-- 6. 收藏表（雪花主键 + 用户文章唯一索引 + 游标覆盖索引）
CREATE TABLE IF NOT EXISTS `favorites` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '收藏记录分布式雪花 ID（非自增）',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '收藏用户雪花 ID（逻辑外键 users.id）',
  `article_id` BIGINT UNSIGNED NOT NULL COMMENT '收藏文章雪花 ID（逻辑外键 articles.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_favorites_user_article` (`user_id`, `article_id`),
  KEY `idx_favorites_user_created` (`user_id`, `created_at`, `id`),
  KEY `idx_favorites_article` (`article_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户收藏表';

-- 7. 动态路由表（显式 category_id 唯一索引替代 JSON_EXTRACT 全表扫 + 排序与启用开关）
CREATE TABLE IF NOT EXISTS `routes` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '路由分布式雪花 ID（非自增）',
  `path` VARCHAR(128) NOT NULL COMMENT '前端页面路径（唯一）',
  `name` VARCHAR(64) NOT NULL COMMENT '路由名称（唯一）',
  `component` VARCHAR(64) NOT NULL COMMENT '前端映射组件名',
  `category_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '关联分类雪花 ID（替代 JSON_EXTRACT）',
  `meta` JSON NOT NULL COMMENT '路由元信息',
  `role` TINYINT UNSIGNED NOT NULL DEFAULT 4 COMMENT '最低访问角色：1 超管 / 2 普管 / 3 普通用户 / 4 游客',
  `parent_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '父级路由雪花 ID',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '菜单排序权重',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用下发',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_routes_path` (`path`),
  UNIQUE KEY `uk_routes_name` (`name`),
  UNIQUE KEY `uk_routes_category_id` (`category_id`),
  KEY `idx_routes_parent_id` (`parent_id`),
  KEY `idx_routes_role_enabled_sort` (`role`, `is_enabled`, `parent_id`, `sort_order`, `id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='前端动态路由表';

-- 8. 评论表（雪花主键 + 软删除 + 置顶/层级复合索引，为 Phase 7 就绪）
CREATE TABLE IF NOT EXISTS `comments` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '评论分布式雪花 ID（非自增）',
  `article_id` BIGINT UNSIGNED NOT NULL COMMENT '所属文章雪花 ID（逻辑外键 articles.id）',
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '评论者雪花 ID（逻辑外键 users.id）',
  `level` TINYINT UNSIGNED NOT NULL COMMENT '层级：1 一级 / 2 二级',
  `root_comment_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '所属一级评论雪花 ID',
  `reply_to_user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '被回复用户雪花 ID',
  `content` TEXT NOT NULL COMMENT '评论内容',
  `is_top` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否置顶',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted_at` DATETIME NULL DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (`id`),
  KEY `idx_comments_article_level_top` (`article_id`, `level`, `is_top`, `created_at`),
  KEY `idx_comments_root` (`root_comment_id`, `created_at`),
  KEY `idx_comments_user_id` (`user_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文章评论表';

-- 9. 站内通知表（雪花主键 + 软删除 + 未读消息复合索引，为 Phase 7 就绪）
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '通知分布式雪花 ID（非自增）',
  `from_user_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '发送者雪花 ID（逻辑外键 users.id）',
  `to_user_id` BIGINT UNSIGNED NOT NULL COMMENT '接收者雪花 ID（逻辑外键 users.id）',
  `comment_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '关联评论雪花 ID（逻辑外键 comments.id）',
  `article_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '关联文章雪花 ID（逻辑外键 articles.id）',
  `type` TINYINT UNSIGNED NOT NULL COMMENT '类型：1 评论 / 2 回复 / 3 收藏 / 4 系统',
  `content` VARCHAR(500) NULL DEFAULT NULL COMMENT '通知内容',
  `target_type` TINYINT UNSIGNED NOT NULL COMMENT '目标类型：1 文章 / 2 评论',
  `target_id` BIGINT UNSIGNED NOT NULL COMMENT '目标实体雪花 ID',
  `is_read` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '是否已读：0 未读 / 1 已读',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted_at` DATETIME NULL DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (`id`),
  KEY `idx_notifications_receiver_read_created` (`to_user_id`, `is_read`, `created_at`),
  KEY `idx_notifications_article` (`article_id`),
  KEY `idx_notifications_comment` (`comment_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='站内通知表';
