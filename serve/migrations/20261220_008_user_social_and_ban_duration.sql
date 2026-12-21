-- ============================================================================
-- Migration: 20261220_008_user_social_and_ban_duration.sql
-- Purpose  : 1) users 表补充 github_url / gitee_url 联系方式字段
--            2) users 表补充 banned_until / ban_reason 支持定时禁言（到期自动解禁）与永久禁言
-- Note     : 全库 64-bit 非自增雪花 ID + 逻辑外键（零物理 FOREIGN KEY）+ ROW_FORMAT=DYNAMIC
-- ============================================================================

ALTER TABLE `users`
  ADD COLUMN `github_url` VARCHAR(255) NULL DEFAULT NULL COMMENT 'GitHub 主页地址' AFTER `bio`,
  ADD COLUMN `gitee_url` VARCHAR(255) NULL DEFAULT NULL COMMENT 'Gitee 主页地址' AFTER `github_url`,
  ADD COLUMN `banned_until` DATETIME NULL DEFAULT NULL COMMENT '禁言到期时间（banned=1 且本字段为 NULL 表示永久禁言）' AFTER `banned`,
  ADD COLUMN `ban_reason` VARCHAR(255) NULL DEFAULT NULL COMMENT '禁言原因说明' AFTER `banned_until`;
