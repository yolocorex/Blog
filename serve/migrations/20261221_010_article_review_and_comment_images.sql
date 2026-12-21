-- ============================================================================
-- Migration: 20261221_010_article_review_and_comment_images.sql
-- Purpose  : 1) articles 表扩展审核流状态（3 待审核 / 4 已驳回）与审核备注/审核人/审核时间字段
--            2) comments 表新增 images JSON 字段，支持评论多图上传与展示（最多 3 张）
-- Note     : 全库 64-bit 非自增雪花 ID + 逻辑外键（零物理 FOREIGN KEY）+ ROW_FORMAT=DYNAMIC
-- ============================================================================

ALTER TABLE `articles`
  MODIFY COLUMN `status` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '文章状态：0 草稿 / 1 已发布 / 2 已归档 / 3 待审核 / 4 已驳回',
  ADD COLUMN `review_remark` VARCHAR(500) NULL DEFAULT NULL COMMENT '审核备注或驳回原因' AFTER `status`,
  ADD COLUMN `reviewed_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '审核人雪花 ID（逻辑关联 users.id）' AFTER `review_remark`,
  ADD COLUMN `reviewed_at` DATETIME NULL DEFAULT NULL COMMENT '最近一次审核时间' AFTER `reviewed_by`;

ALTER TABLE `comments`
  ADD COLUMN `images` JSON NULL DEFAULT NULL COMMENT '评论附图 URL 数组（最多 3 张）' AFTER `content`;
