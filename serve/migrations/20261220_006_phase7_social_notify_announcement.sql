-- ============================================================================
-- Migration: 20261220_006_phase7_social_notify_announcement.sql
-- Purpose  : Phase 7 企业级评论交流、站内信通知与一对一私聊、系统公告完整表结构与 RBAC 路由
-- Note     : 全库 64-bit 非自增雪花 ID + 逻辑外键（零物理 FOREIGN KEY）+ ROW_FORMAT=DYNAMIC
-- ============================================================================

-- 1. 升级 comments 表（补充直接父评 ID、点赞数、子评数、审核状态与覆盖索引）
ALTER TABLE `comments`
  ADD COLUMN `parent_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '直接回复的父评论雪花 ID（一级评论为空）' AFTER `root_comment_id`,
  ADD COLUMN `like_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '点赞计数（事务原子维护）' AFTER `is_top`,
  ADD COLUMN `reply_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '一级评论下二级回复总数（事务原子维护）' AFTER `like_count`,
  ADD COLUMN `status` TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '评论状态：1 正常展示 / 0 管理员隐藏' AFTER `reply_count`,
  ADD KEY `idx_comments_article_status_top` (`article_id`, `level`, `status`, `is_top`, `created_at`),
  ADD KEY `idx_comments_article_hot` (`article_id`, `level`, `status`, `is_top`, `like_count`, `created_at`);

-- 2. 新建 comment_likes 评论点赞关系表（唯一约束幂等防刷）
CREATE TABLE IF NOT EXISTS `comment_likes` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '点赞记录雪花 ID（非自增）',
  `comment_id` BIGINT UNSIGNED NOT NULL COMMENT '评论雪花 ID（逻辑外键 comments.id）',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '点赞用户雪花 ID（逻辑外键 users.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '点赞时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_comment_like_user` (`comment_id`, `user_id`),
  KEY `idx_comment_likes_user` (`user_id`, `created_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评论点赞关联表';

-- 3. 升级 notifications 表（支持 6 类通知、标题、跳转扩展元数据与已读时间）
ALTER TABLE `notifications`
  MODIFY COLUMN `type` TINYINT UNSIGNED NOT NULL COMMENT '通知类型：1 评论文章 / 2 回复评论 / 3 收藏文章 / 4 评论点赞 / 5 私聊消息 / 6 系统公告',
  MODIFY COLUMN `target_type` TINYINT UNSIGNED NOT NULL COMMENT '目标类型：1 文章 / 2 评论 / 3 私聊会话 / 4 系统公告',
  ADD COLUMN `title` VARCHAR(120) NOT NULL DEFAULT '' COMMENT '通知标题' AFTER `type`,
  ADD COLUMN `extra` JSON NULL DEFAULT NULL COMMENT '前端深链扩展信息（articleTitle/conversationId/announcementLevel等）' AFTER `target_id`,
  ADD COLUMN `read_at` DATETIME NULL DEFAULT NULL COMMENT '已读时间' AFTER `is_read`,
  ADD KEY `idx_notifications_to_read_type_created` (`to_user_id`, `is_read`, `type`, `created_at`);

-- 4. 新建 dm_conversations 一对一私聊规范会话表（user_low_id < user_high_id 保证唯一会话）
CREATE TABLE IF NOT EXISTS `dm_conversations` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '会话雪花 ID（非自增）',
  `user_low_id` BIGINT UNSIGNED NOT NULL COMMENT '参与方较小雪花 ID（逻辑外键 users.id）',
  `user_high_id` BIGINT UNSIGNED NOT NULL COMMENT '参与方较大雪花 ID（逻辑外键 users.id）',
  `last_message_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '最后一条消息雪花 ID',
  `last_message_preview` VARCHAR(200) NOT NULL DEFAULT '' COMMENT '最后一条消息预览文案',
  `last_message_at` DATETIME NULL DEFAULT NULL COMMENT '最后消息时间',
  `user_low_unread` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '低 ID 方未读数',
  `user_high_unread` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '高 ID 方未读数',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dm_pair` (`user_low_id`, `user_high_id`),
  KEY `idx_dm_conv_low_last` (`user_low_id`, `last_message_at`),
  KEY `idx_dm_conv_high_last` (`user_high_id`, `last_message_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户一对一私聊会话表';

-- 5. 新建 dm_messages 私聊消息明细表
CREATE TABLE IF NOT EXISTS `dm_messages` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '私聊消息雪花 ID（非自增）',
  `conversation_id` BIGINT UNSIGNED NOT NULL COMMENT '所属会话雪花 ID（逻辑外键 dm_conversations.id）',
  `sender_id` BIGINT UNSIGNED NOT NULL COMMENT '发送者雪花 ID（逻辑外键 users.id）',
  `receiver_id` BIGINT UNSIGNED NOT NULL COMMENT '接收者雪花 ID（逻辑外键 users.id）',
  `content` VARCHAR(1000) NOT NULL COMMENT '私聊文本内容',
  `is_read` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '接收方是否已读：0 未读 / 1 已读',
  `read_at` DATETIME NULL DEFAULT NULL COMMENT '已读时间',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '发送时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted_at` DATETIME NULL DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (`id`),
  KEY `idx_dm_msg_conv_created` (`conversation_id`, `created_at`, `id`),
  KEY `idx_dm_msg_receiver_read` (`receiver_id`, `is_read`, `created_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户私聊消息表';

-- 6. 新建 announcements 系统公告表
CREATE TABLE IF NOT EXISTS `announcements` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '公告雪花 ID（非自增）',
  `title` VARCHAR(120) NOT NULL COMMENT '公告标题',
  `summary` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '顶部横幅简短摘要',
  `content` TEXT NOT NULL COMMENT '公告详细内容（支持纯文本/Markdown）',
  `level` VARCHAR(16) NOT NULL DEFAULT 'info' COMMENT '公告级别：info / warning / important',
  `display_mode` VARCHAR(16) NOT NULL DEFAULT 'banner' COMMENT '展示形式：banner / modal / both',
  `is_pinned` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否置顶公告',
  `status` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '发布状态：0 草稿 / 1 已发布 / 2 已下线',
  `published_at` DATETIME NULL DEFAULT NULL COMMENT '发布时间',
  `expires_at` DATETIME NULL DEFAULT NULL COMMENT '过期时间（NULL 长期有效）',
  `publisher_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '发布人雪花 ID（逻辑外键 users.id）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `deleted_at` DATETIME NULL DEFAULT NULL COMMENT '软删除时间',
  PRIMARY KEY (`id`),
  KEY `idx_announcements_status_pin_pub` (`status`, `is_pinned`, `published_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统公告表';

-- 7. 新建 announcement_reads 系统公告已读回执表
CREATE TABLE IF NOT EXISTS `announcement_reads` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '已读记录雪花 ID（非自增）',
  `announcement_id` BIGINT UNSIGNED NOT NULL COMMENT '公告雪花 ID（逻辑外键 announcements.id）',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '已读用户雪花 ID（逻辑外键 users.id）',
  `read_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '已读时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_announcement_read_user` (`announcement_id`, `user_id`),
  KEY `idx_announcement_reads_user` (`user_id`, `read_at`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统公告用户已读回执表';

-- 8. 注册 Phase 7 后台管理动态路由与 RBAC 授权
UPDATE `routes`
SET `permission_code` = 'client:notify', `is_enabled` = 1, `is_builtin` = 1
WHERE `id` = 9;

INSERT IGNORE INTO `routes`
  (`id`, `path`, `name`, `component`, `permission_code`, `category_id`, `meta`, `node_type`, `parent_id`, `sort_order`, `is_enabled`, `is_builtin`, `created_at`, `updated_at`)
VALUES
  (23, 'comments', 'comments', 'Comments', 'admin:comments', NULL, '{"icon": "CommentOutlined", "type": "admin", "title": "评论管理"}', 'menu', NULL, 5, 1, 1, NOW(), NOW()),
  (24, 'announcements', 'announcements', 'Announcements', 'admin:announcements', NULL, '{"icon": "NotificationOutlined", "type": "admin", "title": "系统公告"}', 'menu', NULL, 6, 1, 1, NOW(), NOW());

INSERT IGNORE INTO `role_routes` (`role_id`, `route_id`) VALUES
  (1, 9), (2, 9), (3, 9),
  (1, 23), (2, 23),
  (1, 24);

-- 9. 预置 Phase 7 数据字典（通知类型、公告级别、公告状态）
INSERT IGNORE INTO `dict_types` (`id`, `code`, `name`, `description`, `is_builtin`, `is_enabled`, `sort_order`) VALUES
  (8, 'notification_type', '站内通知类型', '站内信互动与系统通知分类', 1, 1, 8),
  (9, 'announcement_level', '系统公告级别', '系统公告重要程度分级', 1, 1, 9),
  (10, 'announcement_status', '系统公告状态', '系统公告发布生命周期状态', 1, 1, 10);

INSERT IGNORE INTO `dict_items` (`id`, `dict_type_id`, `label`, `value`, `color`, `sort_order`, `is_default`, `is_enabled`) VALUES
  (31, 8, '评论文章', '1', 'blue', 1, 0, 1),
  (32, 8, '回复评论', '2', 'cyan', 2, 0, 1),
  (33, 8, '收藏文章', '3', 'gold', 3, 0, 1),
  (34, 8, '评论点赞', '4', 'magenta', 4, 0, 1),
  (35, 8, '私聊消息', '5', 'purple', 5, 0, 1),
  (36, 8, '系统公告', '6', 'red', 6, 0, 1),
  (37, 9, '常规通知', 'info', 'blue', 1, 1, 1),
  (38, 9, '提醒预警', 'warning', 'orange', 2, 0, 1),
  (39, 9, '重要公告', 'important', 'red', 3, 0, 1),
  (40, 10, '草稿', '0', 'default', 1, 1, 1),
  (41, 10, '已发布', '1', 'green', 2, 0, 1),
  (42, 10, '已下线', '2', 'volcano', 3, 0, 1);
