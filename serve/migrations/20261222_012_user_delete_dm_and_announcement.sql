-- ============================================================================
-- Migration: 20261222_012_user_delete_dm_and_announcement.sql
-- Purpose  : 1) announcement_reads 表新增 is_deleted 字段支持用户单边删除系统公告
--            2) dm_conversations 表新增 user_low_cleared_at / user_high_cleared_at 支持单边删除会话
--            3) dm_messages 表新增 deleted_by_sender / deleted_by_receiver 支持单边删除单条私聊消息
-- Note     : 全库零物理 FOREIGN KEY，ROW_FORMAT=DYNAMIC
-- ============================================================================

ALTER TABLE `announcement_reads`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '用户是否已从本人站内信删除该公告' AFTER `read_at`;

ALTER TABLE `dm_conversations`
  ADD COLUMN `user_low_cleared_at` DATETIME NULL DEFAULT NULL COMMENT 'user_low_id 清空/删除该会话的时间点' AFTER `user_high_unread`,
  ADD COLUMN `user_high_cleared_at` DATETIME NULL DEFAULT NULL COMMENT 'user_high_id 清空/删除该会话的时间点' AFTER `user_low_cleared_at`;

ALTER TABLE `dm_messages`
  ADD COLUMN `deleted_by_sender` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '发送者是否单边删除该消息' AFTER `read_at`,
  ADD COLUMN `deleted_by_receiver` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '接收者是否单边删除该消息' AFTER `deleted_by_sender`;
