-- ============================================================================
-- Migration: 20261220_007_social_perf_and_announcement_schedule.sql
-- Purpose  : 1) 系统公告支持定时生效时间 starts_at 与生效窗口覆盖索引
--            2) 评论二级预览窗口函数覆盖索引
--            3) 私聊消息基于雪花 ID 游标翻页覆盖索引
-- Note     : 全库 64-bit 非自增雪花 ID + 逻辑外键（零物理 FOREIGN KEY）+ ROW_FORMAT=DYNAMIC
-- ============================================================================

-- 1. 升级 announcements 表：补充定时生效时间 starts_at 与生效窗口索引
ALTER TABLE `announcements`
  ADD COLUMN `starts_at` DATETIME NULL DEFAULT NULL COMMENT '定时生效时间（NULL 表示发布即生效）' AFTER `published_at`,
  ADD KEY `idx_announcements_active_window` (`status`, `is_pinned`, `starts_at`, `expires_at`, `published_at`);

-- 2. 升级 comments 表：补充二级子评论按主评论分组排序的覆盖索引（服务窗口函数 Top-N 预览）
ALTER TABLE `comments`
  ADD KEY `idx_comments_root_status_created` (`root_comment_id`, `level`, `status`, `created_at`, `id`);

-- 3. 升级 dm_messages 表：补充基于单调递增雪花 ID 的游标分页索引（消除 OFFSET 深分页）
ALTER TABLE `dm_messages`
  ADD KEY `idx_dm_msg_conv_id` (`conversation_id`, `id`);
