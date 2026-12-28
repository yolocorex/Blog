-- ============================================================================
-- Migration: 20261222_001_init_postgres_enterprise_schema.sql
-- Target   : PostgreSQL 16+ (Timezone: Asia/Shanghai, Encoding: UTF8)
-- Purpose  : yolo-blog 企业级全栈博客系统 21 张业务表全量收敛建表基线与内置元数据初始化
--
-- 核心架构约束（ADR-002 / ADR-003 / ADR-009 / ADR-010）：
--   1. 全表严禁 SERIAL / GENERATED IDENTITY 自增主键，统一采用 64-bit Snowflake BIGINT 主键
--      （2025 纪元起 69 年正数雪花 ID <= 2^63 - 1，node-postgres 原生反序列化为 string 防精度丢失）；
--   2. 全库采用「逻辑外键 + B-Tree 复合/覆盖索引」，零物理 FOREIGN KEY 约束，避免高并发锁放大与死锁，
--      跨表级联清理由 NestJS TransactionService 在同一事务内显式完成；
--   3. 时间列统一采用 TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP，配套通用触发器自动刷新 updated_at；
--   4. 动态扩展结构统一采用 JSONB，大文本采用 TEXT（PostgreSQL TOAST 自动压缩与页外存储）。
-- ============================================================================

SET client_encoding = 'UTF8';
SET TIME ZONE 'Asia/Shanghai';

-- 通用 updated_at 自动刷新触发器函数（兼容应用层与手工 SQL 运维更新）
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. RBAC 角色定义表 (roles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "roles" (
  "id" BIGINT NOT NULL,
  "code" VARCHAR(32) NOT NULL,
  "name" VARCHAR(64) NOT NULL,
  "level" SMALLINT NOT NULL DEFAULT 3,
  "data_scope" VARCHAR(16) NOT NULL DEFAULT 'SELF',
  "description" VARCHAR(255) NOT NULL DEFAULT '',
  "is_builtin" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_roles" PRIMARY KEY ("id"),
  CONSTRAINT "uk_roles_code" UNIQUE ("code"),
  CONSTRAINT "uk_roles_level" UNIQUE ("level")
);

CREATE INDEX IF NOT EXISTS "idx_roles_enabled_sort" ON "roles" ("is_enabled", "sort_order", "id");

DROP TRIGGER IF EXISTS "trg_roles_updated_at" ON "roles";
CREATE TRIGGER "trg_roles_updated_at"
BEFORE UPDATE ON "roles"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 2. 用户表 (users) — 软删除 + RBAC role_id + 定时禁言 + 防暴力破解阶梯锁定
-- ============================================================================
CREATE TABLE IF NOT EXISTS "users" (
  "id" BIGINT NOT NULL,
  "username" VARCHAR(64) NOT NULL,
  "email" VARCHAR(128) NOT NULL,
  "password" VARCHAR(255) NOT NULL,
  "avatar" VARCHAR(500) NULL DEFAULT NULL,
  "bio" VARCHAR(255) NULL DEFAULT NULL,
  "github_url" VARCHAR(255) NULL DEFAULT NULL,
  "gitee_url" VARCHAR(255) NULL DEFAULT NULL,
  "role_id" BIGINT NOT NULL DEFAULT 3,
  "banned" BOOLEAN NOT NULL DEFAULT FALSE,
  "banned_until" TIMESTAMPTZ NULL DEFAULT NULL,
  "ban_reason" VARCHAR(255) NULL DEFAULT NULL,
  "is_locked" BOOLEAN NOT NULL DEFAULT FALSE,
  "lock_type" VARCHAR(16) NULL DEFAULT NULL,
  "locked_until" TIMESTAMPTZ NULL DEFAULT NULL,
  "lock_reason" VARCHAR(255) NULL DEFAULT NULL,
  "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  "last_login_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "last_login_ip" VARCHAR(64) NULL DEFAULT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ NULL DEFAULT NULL,
  CONSTRAINT "pk_users" PRIMARY KEY ("id"),
  CONSTRAINT "uk_users_username" UNIQUE ("username"),
  CONSTRAINT "uk_users_email" UNIQUE ("email")
);

CREATE INDEX IF NOT EXISTS "idx_users_role_id_deleted_created" ON "users" ("role_id", "deleted_at", "created_at");
CREATE INDEX IF NOT EXISTS "idx_users_locked_until" ON "users" ("is_locked", "locked_until");

DROP TRIGGER IF EXISTS "trg_users_updated_at" ON "users";
CREATE TRIGGER "trg_users_updated_at"
BEFORE UPDATE ON "users"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 3. 文章分类表 (categories)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "categories" (
  "id" BIGINT NOT NULL,
  "name" VARCHAR(64) NOT NULL,
  "slug" VARCHAR(64) NOT NULL,
  "icon" VARCHAR(64) NOT NULL,
  "description" VARCHAR(255) NULL DEFAULT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_categories" PRIMARY KEY ("id"),
  CONSTRAINT "uk_categories_name" UNIQUE ("name"),
  CONSTRAINT "uk_categories_slug" UNIQUE ("slug")
);

CREATE INDEX IF NOT EXISTS "idx_categories_sort" ON "categories" ("sort_order", "id");

DROP TRIGGER IF EXISTS "trg_categories_updated_at" ON "categories";
CREATE TRIGGER "trg_categories_updated_at"
BEFORE UPDATE ON "categories"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 4. 文章标签表 (tags)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "tags" (
  "id" BIGINT NOT NULL,
  "name" VARCHAR(64) NOT NULL,
  "is_builtin" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_tags" PRIMARY KEY ("id"),
  CONSTRAINT "uk_tags_name" UNIQUE ("name")
);

CREATE INDEX IF NOT EXISTS "idx_tags_builtin_created" ON "tags" ("is_builtin", "created_at");

DROP TRIGGER IF EXISTS "trg_tags_updated_at" ON "tags";
CREATE TRIGGER "trg_tags_updated_at"
BEFORE UPDATE ON "tags"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 5. 文章主表 (articles) — 状态 0草稿/1已发布/2已归档/3待审核/4已驳回 + 6 组高频索引
-- ============================================================================
CREATE TABLE IF NOT EXISTS "articles" (
  "id" BIGINT NOT NULL,
  "user_id" BIGINT NULL DEFAULT NULL,
  "category_id" BIGINT NULL DEFAULT NULL,
  "title" VARCHAR(120) NOT NULL,
  "summary" VARCHAR(500) NOT NULL,
  "content" TEXT NOT NULL,
  "cover_image" VARCHAR(500) NULL DEFAULT NULL,
  "status" SMALLINT NOT NULL DEFAULT 1,
  "review_remark" VARCHAR(500) NULL DEFAULT NULL,
  "reviewed_by" BIGINT NULL DEFAULT NULL,
  "reviewed_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "is_top" BOOLEAN NOT NULL DEFAULT FALSE,
  "published_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "word_count" INTEGER NOT NULL DEFAULT 0,
  "view_count" INTEGER NOT NULL DEFAULT 0,
  "favorite_count" INTEGER NOT NULL DEFAULT 0,
  "comment_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_articles" PRIMARY KEY ("id"),
  CONSTRAINT "uk_articles_user_title" UNIQUE ("user_id", "title")
);

CREATE INDEX IF NOT EXISTS "idx_articles_status_created" ON "articles" ("status", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_articles_status_top_created" ON "articles" ("status", "is_top", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_articles_status_view" ON "articles" ("status", "view_count", "id");
CREATE INDEX IF NOT EXISTS "idx_articles_category_created" ON "articles" ("category_id", "status", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_articles_user_created" ON "articles" ("user_id", "created_at", "id");

DROP TRIGGER IF EXISTS "trg_articles_updated_at" ON "articles";
CREATE TRIGGER "trg_articles_updated_at"
BEFORE UPDATE ON "articles"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 6. 文章-标签关联中间表 (article_tags)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "article_tags" (
  "article_id" BIGINT NOT NULL,
  "tag_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_article_tags" PRIMARY KEY ("article_id", "tag_id")
);

CREATE INDEX IF NOT EXISTS "idx_article_tags_tag_article" ON "article_tags" ("tag_id", "article_id");

DROP TRIGGER IF EXISTS "trg_article_tags_updated_at" ON "article_tags";
CREATE TRIGGER "trg_article_tags_updated_at"
BEFORE UPDATE ON "article_tags"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 7. 用户收藏表 (favorites)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "favorites" (
  "id" BIGINT NOT NULL,
  "user_id" BIGINT NOT NULL,
  "article_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_favorites" PRIMARY KEY ("id"),
  CONSTRAINT "uk_favorites_user_article" UNIQUE ("user_id", "article_id")
);

CREATE INDEX IF NOT EXISTS "idx_favorites_user_created" ON "favorites" ("user_id", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_favorites_article" ON "favorites" ("article_id");

DROP TRIGGER IF EXISTS "trg_favorites_updated_at" ON "favorites";
CREATE TRIGGER "trg_favorites_updated_at"
BEFORE UPDATE ON "favorites"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 8. 用户关注关系表 (user_follows)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "user_follows" (
  "id" BIGINT NOT NULL,
  "follower_id" BIGINT NOT NULL,
  "following_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_user_follows" PRIMARY KEY ("id"),
  CONSTRAINT "uk_user_follow_pair" UNIQUE ("follower_id", "following_id")
);

CREATE INDEX IF NOT EXISTS "idx_user_follows_following" ON "user_follows" ("following_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_user_follows_follower" ON "user_follows" ("follower_id", "created_at");

-- ============================================================================
-- 9. 动态路由菜单表 (routes) — 最多三级树 + 显式 category_id 唯一约束
-- ============================================================================
CREATE TABLE IF NOT EXISTS "routes" (
  "id" BIGINT NOT NULL,
  "path" VARCHAR(128) NOT NULL,
  "name" VARCHAR(64) NOT NULL,
  "component" VARCHAR(64) NOT NULL,
  "permission_code" VARCHAR(64) NULL DEFAULT NULL,
  "category_id" BIGINT NULL DEFAULT NULL,
  "meta" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "node_type" VARCHAR(16) NOT NULL DEFAULT 'menu',
  "parent_id" BIGINT NULL DEFAULT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_builtin" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_routes" PRIMARY KEY ("id"),
  CONSTRAINT "uk_routes_path" UNIQUE ("path"),
  CONSTRAINT "uk_routes_name" UNIQUE ("name"),
  CONSTRAINT "uk_routes_permission_code" UNIQUE ("permission_code"),
  CONSTRAINT "uk_routes_category_id" UNIQUE ("category_id")
);

CREATE INDEX IF NOT EXISTS "idx_routes_enabled_sort" ON "routes" ("is_enabled", "parent_id", "sort_order", "id");

DROP TRIGGER IF EXISTS "trg_routes_updated_at" ON "routes";
CREATE TRIGGER "trg_routes_updated_at"
BEFORE UPDATE ON "routes"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 10. 角色-路由权限关联表 (role_routes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "role_routes" (
  "role_id" BIGINT NOT NULL,
  "route_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_role_routes" PRIMARY KEY ("role_id", "route_id")
);

CREATE INDEX IF NOT EXISTS "idx_role_routes_route_id" ON "role_routes" ("route_id", "role_id");

-- ============================================================================
-- 11. 评论表 (comments) — 支持多图 JSONB、置顶、最热/最新与窗口函数 Top-N 预览覆盖索引
-- ============================================================================
CREATE TABLE IF NOT EXISTS "comments" (
  "id" BIGINT NOT NULL,
  "article_id" BIGINT NOT NULL,
  "user_id" BIGINT NULL DEFAULT NULL,
  "level" SMALLINT NOT NULL,
  "root_comment_id" BIGINT NULL DEFAULT NULL,
  "parent_id" BIGINT NULL DEFAULT NULL,
  "reply_to_user_id" BIGINT NULL DEFAULT NULL,
  "content" TEXT NOT NULL,
  "images" JSONB NULL DEFAULT NULL,
  "is_top" BOOLEAN NOT NULL DEFAULT FALSE,
  "like_count" INTEGER NOT NULL DEFAULT 0,
  "reply_count" INTEGER NOT NULL DEFAULT 0,
  "status" SMALLINT NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ NULL DEFAULT NULL,
  CONSTRAINT "pk_comments" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_comments_article_status_top" ON "comments" ("article_id", "level", "status", "is_top", "created_at");
CREATE INDEX IF NOT EXISTS "idx_comments_article_hot" ON "comments" ("article_id", "level", "status", "is_top", "like_count", "created_at");
CREATE INDEX IF NOT EXISTS "idx_comments_root_status_created" ON "comments" ("root_comment_id", "level", "status", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_comments_user" ON "comments" ("user_id", "created_at");

DROP TRIGGER IF EXISTS "trg_comments_updated_at" ON "comments";
CREATE TRIGGER "trg_comments_updated_at"
BEFORE UPDATE ON "comments"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 12. 评论点赞关联表 (comment_likes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "comment_likes" (
  "id" BIGINT NOT NULL,
  "comment_id" BIGINT NOT NULL,
  "user_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_comment_likes" PRIMARY KEY ("id"),
  CONSTRAINT "uk_comment_like_user" UNIQUE ("comment_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "idx_comment_likes_user" ON "comment_likes" ("user_id", "created_at");

-- ============================================================================
-- 13. 站内通知表 (notifications) — 7 类互动/系统通知
-- ============================================================================
CREATE TABLE IF NOT EXISTS "notifications" (
  "id" BIGINT NOT NULL,
  "from_user_id" BIGINT NULL DEFAULT NULL,
  "to_user_id" BIGINT NOT NULL,
  "comment_id" BIGINT NULL DEFAULT NULL,
  "article_id" BIGINT NULL DEFAULT NULL,
  "type" SMALLINT NOT NULL,
  "title" VARCHAR(120) NOT NULL DEFAULT '',
  "content" VARCHAR(500) NULL DEFAULT NULL,
  "target_type" SMALLINT NOT NULL,
  "target_id" BIGINT NOT NULL,
  "extra" JSONB NULL DEFAULT NULL,
  "is_read" SMALLINT NOT NULL DEFAULT 0,
  "read_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ NULL DEFAULT NULL,
  CONSTRAINT "pk_notifications" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_notifications_to_read_type_created" ON "notifications" ("to_user_id", "is_read", "type", "created_at");

DROP TRIGGER IF EXISTS "trg_notifications_updated_at" ON "notifications";
CREATE TRIGGER "trg_notifications_updated_at"
BEFORE UPDATE ON "notifications"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 14. 一对一私聊规范会话表 (dm_conversations)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "dm_conversations" (
  "id" BIGINT NOT NULL,
  "user_low_id" BIGINT NOT NULL,
  "user_high_id" BIGINT NOT NULL,
  "last_message_id" BIGINT NULL DEFAULT NULL,
  "last_message_preview" VARCHAR(200) NOT NULL DEFAULT '',
  "last_message_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "user_low_unread" INTEGER NOT NULL DEFAULT 0,
  "user_high_unread" INTEGER NOT NULL DEFAULT 0,
  "user_low_cleared_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "user_high_cleared_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_dm_conversations" PRIMARY KEY ("id"),
  CONSTRAINT "uk_dm_pair" UNIQUE ("user_low_id", "user_high_id")
);

CREATE INDEX IF NOT EXISTS "idx_dm_conv_low_last" ON "dm_conversations" ("user_low_id", "last_message_at");
CREATE INDEX IF NOT EXISTS "idx_dm_conv_high_last" ON "dm_conversations" ("user_high_id", "last_message_at");

DROP TRIGGER IF EXISTS "trg_dm_conversations_updated_at" ON "dm_conversations";
CREATE TRIGGER "trg_dm_conversations_updated_at"
BEFORE UPDATE ON "dm_conversations"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 15. 私聊消息明细表 (dm_messages)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "dm_messages" (
  "id" BIGINT NOT NULL,
  "conversation_id" BIGINT NOT NULL,
  "sender_id" BIGINT NOT NULL,
  "receiver_id" BIGINT NOT NULL,
  "content" VARCHAR(1000) NOT NULL,
  "is_read" BOOLEAN NOT NULL DEFAULT FALSE,
  "read_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "deleted_by_sender" BOOLEAN NOT NULL DEFAULT FALSE,
  "deleted_by_receiver" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ NULL DEFAULT NULL,
  CONSTRAINT "pk_dm_messages" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_dm_msg_conv_id" ON "dm_messages" ("conversation_id", "id");
CREATE INDEX IF NOT EXISTS "idx_dm_msg_conv_created" ON "dm_messages" ("conversation_id", "created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_dm_msg_receiver_read" ON "dm_messages" ("receiver_id", "is_read", "created_at");

DROP TRIGGER IF EXISTS "trg_dm_messages_updated_at" ON "dm_messages";
CREATE TRIGGER "trg_dm_messages_updated_at"
BEFORE UPDATE ON "dm_messages"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 16. 系统公告表 (announcements)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "announcements" (
  "id" BIGINT NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "summary" VARCHAR(255) NOT NULL DEFAULT '',
  "content" TEXT NOT NULL,
  "level" VARCHAR(16) NOT NULL DEFAULT 'info',
  "display_mode" VARCHAR(16) NOT NULL DEFAULT 'banner',
  "is_pinned" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" SMALLINT NOT NULL DEFAULT 0,
  "published_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "starts_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "expires_at" TIMESTAMPTZ NULL DEFAULT NULL,
  "publisher_id" BIGINT NULL DEFAULT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ NULL DEFAULT NULL,
  CONSTRAINT "pk_announcements" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_announcements_active_window" ON "announcements" ("status", "is_pinned", "starts_at", "expires_at", "published_at");

DROP TRIGGER IF EXISTS "trg_announcements_updated_at" ON "announcements";
CREATE TRIGGER "trg_announcements_updated_at"
BEFORE UPDATE ON "announcements"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 17. 系统公告用户已读回执表 (announcement_reads)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "announcement_reads" (
  "id" BIGINT NOT NULL,
  "announcement_id" BIGINT NOT NULL,
  "user_id" BIGINT NOT NULL,
  "read_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "is_deleted" BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT "pk_announcement_reads" PRIMARY KEY ("id"),
  CONSTRAINT "uk_announcement_read_user" UNIQUE ("announcement_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "idx_announcement_reads_user" ON "announcement_reads" ("user_id", "read_at");

-- ============================================================================
-- 18. 数据字典类型表 (dict_types)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "dict_types" (
  "id" BIGINT NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  "name" VARCHAR(64) NOT NULL,
  "description" VARCHAR(255) NOT NULL DEFAULT '',
  "is_builtin" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_dict_types" PRIMARY KEY ("id"),
  CONSTRAINT "uk_dict_types_code" UNIQUE ("code")
);

CREATE INDEX IF NOT EXISTS "idx_dict_types_enabled_sort" ON "dict_types" ("is_enabled", "sort_order", "id");

DROP TRIGGER IF EXISTS "trg_dict_types_updated_at" ON "dict_types";
CREATE TRIGGER "trg_dict_types_updated_at"
BEFORE UPDATE ON "dict_types"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 19. 数据字典明细表 (dict_items)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "dict_items" (
  "id" BIGINT NOT NULL,
  "dict_type_id" BIGINT NOT NULL,
  "label" VARCHAR(64) NOT NULL,
  "value" VARCHAR(64) NOT NULL,
  "color" VARCHAR(32) NOT NULL DEFAULT 'default',
  "is_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_builtin" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "remark" VARCHAR(255) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_dict_items" PRIMARY KEY ("id"),
  CONSTRAINT "uk_dict_items_type_value" UNIQUE ("dict_type_id", "value")
);

CREATE INDEX IF NOT EXISTS "idx_dict_items_type_sort" ON "dict_items" ("dict_type_id", "is_enabled", "sort_order", "id");

DROP TRIGGER IF EXISTS "trg_dict_items_updated_at" ON "dict_items";
CREATE TRIGGER "trg_dict_items_updated_at"
BEFORE UPDATE ON "dict_items"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 20. 全站系统配置表 (site_settings)
-- ============================================================================
CREATE TABLE IF NOT EXISTS "site_settings" (
  "setting_key" VARCHAR(64) NOT NULL,
  "setting_value" VARCHAR(512) NOT NULL,
  "description" VARCHAR(255) NOT NULL DEFAULT '',
  "updated_by" BIGINT NULL DEFAULT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_site_settings" PRIMARY KEY ("setting_key")
);

DROP TRIGGER IF EXISTS "trg_site_settings_updated_at" ON "site_settings";
CREATE TRIGGER "trg_site_settings_updated_at"
BEFORE UPDATE ON "site_settings"
FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

-- ============================================================================
-- 21. 操作审计日志表 (operation_logs) — 不可变硬记录
-- ============================================================================
CREATE TABLE IF NOT EXISTS "operation_logs" (
  "id" BIGINT NOT NULL,
  "request_id" VARCHAR(64) NOT NULL DEFAULT '',
  "operator_id" BIGINT NULL DEFAULT NULL,
  "operator_name" VARCHAR(64) NOT NULL DEFAULT 'anonymous',
  "operator_role" SMALLINT NULL DEFAULT NULL,
  "module" VARCHAR(32) NOT NULL,
  "action" VARCHAR(64) NOT NULL,
  "description" VARCHAR(255) NOT NULL DEFAULT '',
  "target_type" VARCHAR(32) NULL DEFAULT NULL,
  "target_id" VARCHAR(128) NULL DEFAULT NULL,
  "http_method" VARCHAR(10) NOT NULL,
  "request_path" VARCHAR(255) NOT NULL,
  "request_params" JSONB NULL DEFAULT NULL,
  "status" SMALLINT NOT NULL DEFAULT 1,
  "error_code" VARCHAR(16) NULL DEFAULT NULL,
  "error_message" VARCHAR(255) NULL DEFAULT NULL,
  "ip" VARCHAR(64) NOT NULL DEFAULT '',
  "user_agent" VARCHAR(500) NOT NULL DEFAULT '',
  "duration_ms" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_operation_logs" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_oplog_created_id" ON "operation_logs" ("created_at", "id");
CREATE INDEX IF NOT EXISTS "idx_oplog_operator_created" ON "operation_logs" ("operator_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_oplog_module_action_created" ON "operation_logs" ("module", "action", "created_at");
CREATE INDEX IF NOT EXISTS "idx_oplog_status_created" ON "operation_logs" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_oplog_request_id" ON "operation_logs" ("request_id");

-- ============================================================================
-- 内置系统核心元数据幂等初始化（角色、全站配置、系统路由 9~26、10 组数据字典）
-- ============================================================================

-- 1. 4 个系统内置 RBAC 角色
INSERT INTO "roles" ("id", "code", "name", "level", "data_scope", "description", "is_builtin", "is_enabled", "sort_order")
VALUES
  (1, 'super_admin', '超级管理员', 1, 'ALL', '拥有全站所有菜单、RBAC、字典、API 文档、文章审核与审计日志权限', TRUE, TRUE, 1),
  (2, 'admin', '普通管理员', 2, 'SELF', '可进入后台管理仪表盘、本人文章、评论管理与非内置标签', TRUE, TRUE, 2),
  (3, 'user', '普通用户', 3, 'SELF', '前台阅读、评论互动、私聊、收藏与个人中心管理', TRUE, TRUE, 3),
  (4, 'guest', '游客', 4, 'SELF', '未登录访客默认可见的公开前台路由', TRUE, TRUE, 4)
ON CONFLICT ("id") DO NOTHING;

-- 2. 全站默认配置
INSERT INTO "site_settings" ("setting_key", "setting_value", "description")
VALUES
  ('theme_accent', 'pine', '全站主题主色预设（pine / amber / iris / ocean）'),
  ('article_review_enabled', 'true', '是否开启非超管用户发布/编辑文章先审后发机制（true / false）')
ON CONFLICT ("setting_key") DO NOTHING;

-- 3. 系统内置功能路由（id 9~26；分类动态路由 1~8 由种子或分类管理创建）
INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin")
VALUES
  (9, 'notify', 'notify', 'Notify', 'client:notify', NULL, '{"type": "normal", "title": "站内信"}'::jsonb, 'menu', NULL, 10, TRUE, TRUE),
  (10, 'life-notes', 'lifeNotes', 'LifeNotes', NULL, NULL, '{"type": "header", "title": "生活随笔"}'::jsonb, 'menu', NULL, 11, TRUE, TRUE),
  (11, 'dashboard', 'dashboard', 'Dashboard', 'admin:dashboard', NULL, '{"icon": "HomeOutlined", "type": "admin", "title": "首页"}'::jsonb, 'menu', NULL, 1, TRUE, TRUE),
  (12, 'users', 'users', 'Users', 'admin:users', NULL, '{"icon": "UserOutlined", "type": "admin", "title": "用户管理"}'::jsonb, 'menu', NULL, 2, TRUE, TRUE),
  (13, 'articles', 'articles', 'Articles', 'admin:articles', NULL, '{"icon": "FileOutlined", "type": "admin", "title": "文章管理"}'::jsonb, 'menu', NULL, 3, TRUE, TRUE),
  (14, 'profile', 'profile', 'Profile', 'client:profile', NULL, '{"icon": "UserOutlined", "type": "normal", "title": "个人中心"}'::jsonb, 'menu', NULL, 12, TRUE, TRUE),
  (15, 'favorites', 'favorites', 'Favorites', 'client:favorites', NULL, '{"icon": "StarOutlined", "type": "normal", "title": "我的收藏"}'::jsonb, 'menu', NULL, 13, TRUE, TRUE),
  (16, 'tags', 'tags', 'Tags', 'admin:tags', NULL, '{"icon": "TagOutlined", "type": "admin", "title": "标签管理"}'::jsonb, 'menu', NULL, 4, TRUE, TRUE),
  (17, 'categories', 'categories', 'Categories', 'admin:categories', NULL, '{"icon": "FolderOpenOutlined", "type": "admin", "title": "分类管理"}'::jsonb, 'menu', NULL, 5, TRUE, TRUE),
  (18, 'operation-logs', 'operationLogs', 'OperationLogs', 'admin:audit', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "操作日志"}'::jsonb, 'menu', NULL, 6, TRUE, TRUE),
  (19, 'roles', 'roles', 'Roles', 'admin:roles', NULL, '{"icon": "SafetyCertificateOutlined", "type": "admin", "title": "角色权限"}'::jsonb, 'menu', NULL, 7, TRUE, TRUE),
  (20, 'routes', 'routes', 'Routes', 'admin:routes', NULL, '{"icon": "ApartmentOutlined", "type": "admin", "title": "菜单路由"}'::jsonb, 'menu', NULL, 8, TRUE, TRUE),
  (21, 'dictionaries', 'dictionaries', 'Dictionaries', 'admin:dicts', NULL, '{"icon": "BookOutlined", "type": "admin", "title": "数据字典"}'::jsonb, 'menu', NULL, 9, TRUE, TRUE),
  (22, 'api-docs', 'apiDocs', 'ApiDocs', 'admin:api-docs', NULL, '{"icon": "ApiOutlined", "type": "admin", "title": "接口文档"}'::jsonb, 'menu', NULL, 10, TRUE, TRUE),
  (23, 'comments', 'comments', 'Comments', 'admin:comments', NULL, '{"icon": "CommentOutlined", "type": "admin", "title": "评论管理"}'::jsonb, 'menu', NULL, 5, TRUE, TRUE),
  (24, 'announcements', 'announcements', 'Announcements', 'admin:announcements', NULL, '{"icon": "NotificationOutlined", "type": "admin", "title": "系统公告"}'::jsonb, 'menu', NULL, 6, TRUE, TRUE),
  (25, 'site-settings', 'siteSettings', 'SiteSettings', 'admin:site-settings', NULL, '{"icon": "BgColorsOutlined", "type": "admin", "title": "外观配置"}'::jsonb, 'menu', NULL, 11, TRUE, TRUE),
  (26, 'article-reviews', 'articleReviews', 'ArticleReviews', 'admin:article-reviews', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "文章审核"}'::jsonb, 'menu', NULL, 4, TRUE, TRUE)
ON CONFLICT ("id") DO NOTHING;

-- 系统内置功能路由默认角色授权（不含分类路由 1~8）
INSERT INTO "role_routes" ("role_id", "route_id")
VALUES
  (1, 9), (1, 10), (1, 11), (1, 12), (1, 13), (1, 14), (1, 15), (1, 16), (1, 17),
  (1, 18), (1, 19), (1, 20), (1, 21), (1, 22), (1, 23), (1, 24), (1, 25), (1, 26),
  (2, 9), (2, 10), (2, 11), (2, 13), (2, 14), (2, 15), (2, 16), (2, 23),
  (3, 9), (3, 10), (3, 14), (3, 15),
  (4, 10)
ON CONFLICT ("role_id", "route_id") DO NOTHING;

-- 4. 10 组核心数据字典类型与明细
INSERT INTO "dict_types" ("id", "code", "name", "description", "is_builtin", "is_enabled", "sort_order")
VALUES
  (1, 'article_status', '文章状态', '文章发布与审核生命周期状态（0~4）', TRUE, TRUE, 1),
  (2, 'audit_module', '审计业务模块', '操作审计日志所属业务域分类', TRUE, TRUE, 2),
  (3, 'audit_status', '审计执行状态', '操作审计日志成功/失败结果枚举', TRUE, TRUE, 3),
  (4, 'http_method', 'HTTP 请求方法', 'API 文档与审计日志请求方法配色枚举', TRUE, TRUE, 4),
  (5, 'route_type', '路由菜单类型', '前端动态路由分组与挂载位置类型', TRUE, TRUE, 5),
  (6, 'theme_mode', '主题偏好模式', '前端三态主题模式（浅色 / 暗色 / 跟随系统）', TRUE, TRUE, 6),
  (7, 'role_level', '角色权限等级', 'RBAC 角色等级展示标签映射（数值越小权限越高）', TRUE, TRUE, 7),
  (8, 'notification_type', '站内通知类型', '站内信互动与系统通知分类', TRUE, TRUE, 8),
  (9, 'announcement_level', '系统公告级别', '系统公告重要程度分级', TRUE, TRUE, 9),
  (10, 'announcement_status', '系统公告状态', '系统公告发布生命周期状态', TRUE, TRUE, 10)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "dict_items" ("id", "dict_type_id", "label", "value", "color", "is_default", "is_builtin", "is_enabled", "sort_order", "remark")
VALUES
  (101, 1, '草稿', '0', 'default', FALSE, TRUE, TRUE, 1, '仅作者及有权限管理员可见'),
  (102, 1, '已发布', '1', 'success', TRUE, TRUE, TRUE, 2, '前台公开展示'),
  (103, 1, '已归档', '2', 'warning', FALSE, TRUE, TRUE, 3, '下架留存'),
  (104, 1, '待审核', '3', 'processing', FALSE, TRUE, TRUE, 4, '等待超管审核'),
  (105, 1, '已驳回', '4', 'error', FALSE, TRUE, TRUE, 5, '审核未通过'),
  (201, 2, '认证安全', 'auth', 'purple', FALSE, TRUE, TRUE, 1, '登录/登出/注册/重置密码'),
  (202, 2, '用户管理', 'user', 'blue', FALSE, TRUE, TRUE, 2, '资料/角色/封禁/锁定/删除'),
  (203, 2, '文章管理', 'article', 'cyan', FALSE, TRUE, TRUE, 3, '增删改/审核/导入导出'),
  (204, 2, '分类管理', 'category', 'geekblue', FALSE, TRUE, TRUE, 4, '分类与路由联动'),
  (205, 2, '标签管理', 'tag', 'cyan', FALSE, TRUE, TRUE, 5, '标签维护'),
  (206, 2, '动态路由', 'route', 'gold', FALSE, TRUE, TRUE, 6, '菜单路由配置'),
  (207, 2, '文件上传', 'upload', 'lime', FALSE, TRUE, TRUE, 7, '图片与附件上传'),
  (208, 2, '审计管理', 'audit', 'magenta', FALSE, TRUE, TRUE, 8, '审计日志归档清理'),
  (209, 2, '角色权限', 'role', 'volcano', FALSE, TRUE, TRUE, 9, 'RBAC 角色与授权'),
  (210, 2, '数据字典', 'dict', 'orange', FALSE, TRUE, TRUE, 10, '字典类型与字典项'),
  (211, 2, '评论管理', 'comment', 'blue', FALSE, TRUE, TRUE, 11, '文章评论与状态审核'),
  (212, 2, '系统公告', 'announcement', 'red', FALSE, TRUE, TRUE, 12, '系统公告发布管理'),
  (213, 2, '全站配置', 'site_setting', 'geekblue', FALSE, TRUE, TRUE, 13, '外观主题与审核开关'),
  (301, 3, '成功', '1', 'success', TRUE, TRUE, TRUE, 1, ''),
  (302, 3, '失败', '0', 'error', FALSE, TRUE, TRUE, 2, ''),
  (401, 4, 'GET', 'GET', 'green', FALSE, TRUE, TRUE, 1, '查询读取'),
  (402, 4, 'POST', 'POST', 'blue', FALSE, TRUE, TRUE, 2, '创建或动作'),
  (403, 4, 'PUT', 'PUT', 'orange', FALSE, TRUE, TRUE, 3, '全量更新'),
  (404, 4, 'PATCH', 'PATCH', 'gold', FALSE, TRUE, TRUE, 4, '局部更新'),
  (405, 4, 'DELETE', 'DELETE', 'red', FALSE, TRUE, TRUE, 5, '删除资源'),
  (501, 5, '后台菜单', 'admin', 'blue', TRUE, TRUE, TRUE, 1, '挂载于 /admin 侧边栏'),
  (502, 5, '分类路由', 'category', 'cyan', FALSE, TRUE, TRUE, 2, '与 categories 强联动'),
  (503, 5, '顶栏导航', 'header', 'purple', FALSE, TRUE, TRUE, 3, '前台顶部导航栏'),
  (504, 5, '普通页面', 'normal', 'default', FALSE, TRUE, TRUE, 4, '前台个人中心等页面'),
  (601, 6, '浅色模式', 'light', 'gold', FALSE, TRUE, TRUE, 1, ''),
  (602, 6, '暗色模式', 'dark', 'geekblue', FALSE, TRUE, TRUE, 2, ''),
  (603, 6, '跟随系统', 'system', 'default', TRUE, TRUE, TRUE, 3, ''),
  (701, 7, '超级管理员', '1', 'red', FALSE, TRUE, TRUE, 1, '最高权限'),
  (702, 7, '普通管理员', '2', 'blue', FALSE, TRUE, TRUE, 2, '受限后台权限'),
  (703, 7, '普通用户', '3', 'default', TRUE, TRUE, TRUE, 3, '前台注册用户'),
  (704, 7, '游客', '4', 'default', FALSE, TRUE, TRUE, 4, '未登录访客'),
  (31, 8, '评论文章', '1', 'blue', FALSE, TRUE, TRUE, 1, ''),
  (32, 8, '回复评论', '2', 'cyan', FALSE, TRUE, TRUE, 2, ''),
  (33, 8, '收藏文章', '3', 'gold', FALSE, TRUE, TRUE, 3, ''),
  (34, 8, '评论点赞', '4', 'magenta', FALSE, TRUE, TRUE, 4, ''),
  (35, 8, '私聊消息', '5', 'purple', FALSE, TRUE, TRUE, 5, ''),
  (36, 8, '系统公告', '6', 'red', FALSE, TRUE, TRUE, 6, ''),
  (43, 8, '关注用户', '7', 'green', FALSE, TRUE, TRUE, 7, ''),
  (37, 9, '常规通知', 'info', 'blue', TRUE, TRUE, TRUE, 1, ''),
  (38, 9, '提醒预警', 'warning', 'orange', FALSE, TRUE, TRUE, 2, ''),
  (39, 9, '重要公告', 'important', 'red', FALSE, TRUE, TRUE, 3, ''),
  (40, 10, '草稿', '0', 'default', TRUE, TRUE, TRUE, 1, ''),
  (41, 10, '已发布', '1', 'green', FALSE, TRUE, TRUE, 2, ''),
  (42, 10, '已下线', '2', 'volcano', FALSE, TRUE, TRUE, 3, '')
ON CONFLICT ("id") DO NOTHING;
