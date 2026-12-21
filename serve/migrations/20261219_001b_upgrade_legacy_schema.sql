-- ============================================================================
-- Migration: 20261219_001b_upgrade_legacy_schema.sql
-- Purpose  : 存量旧库（INT AUTO_INCREMENT）无损升级至企业级 64-bit 雪花 ID 结构
-- Safety   :
--   1. 不删除任何历史数据（执行前仍建议做一次 mysqldump 备份）；
--   2. 全程幂等：动态判断表/列/索引/外键存在性，支持重复执行不报错；
--   3. 兼容 MySQL 8.0+ / Navicat / DBeaver / DataGrip / mysql 命令行。
-- Usage    : 先运行本脚本，再运行 20261219_002_create_operation_logs.sql
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP PROCEDURE IF EXISTS `__yolo_drop_table_fks`;
DROP PROCEDURE IF EXISTS `__yolo_add_column_if_missing`;
DROP PROCEDURE IF EXISTS `__yolo_modify_column_if_exists`;
DROP PROCEDURE IF EXISTS `__yolo_add_index_if_missing`;
DROP PROCEDURE IF EXISTS `__yolo_add_fk_if_missing`;

DELIMITER $$

-- 1. 动态移除指定表上全部旧外键（兼容 Sequelize 自动生成的 *_ibfk_* 命名）
CREATE PROCEDURE `__yolo_drop_table_fks`(IN p_table VARCHAR(64))
BEGIN
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_fk_name VARCHAR(128);
  DECLARE cur CURSOR FOR
    SELECT CONSTRAINT_NAME
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND CONSTRAINT_TYPE = 'FOREIGN KEY';
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  OPEN cur;
  fk_loop: LOOP
    FETCH cur INTO v_fk_name;
    IF v_done = 1 THEN
      LEAVE fk_loop;
    END IF;
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` DROP FOREIGN KEY `', v_fk_name, '`');
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END LOOP;
  CLOSE cur;
END$$

-- 2. 幂等补齐缺失字段
CREATE PROCEDURE `__yolo_add_column_if_missing`(
  IN p_table VARCHAR(64),
  IN p_col VARCHAR(64),
  IN p_definition TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_col
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_col, '` ', p_definition);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

-- 3. 幂等升级既有字段类型（INT AUTO_INCREMENT -> BIGINT UNSIGNED）
CREATE PROCEDURE `__yolo_modify_column_if_exists`(
  IN p_table VARCHAR(64),
  IN p_col VARCHAR(64),
  IN p_definition TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_col
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` MODIFY COLUMN `', p_col, '` ', p_definition);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

-- 4. 幂等创建缺失索引（按索引名判断）
CREATE PROCEDURE `__yolo_add_index_if_missing`(
  IN p_table VARCHAR(64),
  IN p_index_name VARCHAR(128),
  IN p_index_ddl TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND INDEX_NAME = p_index_name
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` ADD ', p_index_ddl);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

-- 5. 幂等重建命名外键约束
CREATE PROCEDURE `__yolo_add_fk_if_missing`(
  IN p_table VARCHAR(64),
  IN p_ref_table VARCHAR(64),
  IN p_fk_name VARCHAR(128),
  IN p_fk_ddl TEXT
)
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table
  ) AND EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_ref_table
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND CONSTRAINT_NAME = p_fk_name
      AND CONSTRAINT_TYPE = 'FOREIGN KEY'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` ADD CONSTRAINT `', p_fk_name, '` ', p_fk_ddl);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

-- ============================================================================
-- Step 1: 解除所有旧外键约束（避免 INT -> BIGINT UNSIGNED 报 3780 类型不兼容）
-- ============================================================================
CALL `__yolo_drop_table_fks`('articles');
CALL `__yolo_drop_table_fks`('article_tags');
CALL `__yolo_drop_table_fks`('favorites');
CALL `__yolo_drop_table_fks`('comments');
CALL `__yolo_drop_table_fks`('notifications');

-- ============================================================================
-- Step 2: 补齐全部扩展字段
-- ============================================================================
-- users
CALL `__yolo_add_column_if_missing`('users', 'bio', 'VARCHAR(255) NULL DEFAULT NULL COMMENT ''个人简介（扩展字段）'' AFTER `avatar`');
CALL `__yolo_add_column_if_missing`('users', 'last_login_at', 'DATETIME NULL DEFAULT NULL COMMENT ''最近登录时间'' AFTER `banned`');
CALL `__yolo_add_column_if_missing`('users', 'last_login_ip', 'VARCHAR(64) NULL DEFAULT NULL COMMENT ''最近登录 IP（安全审计）'' AFTER `last_login_at`');

-- categories
CALL `__yolo_add_column_if_missing`('categories', 'description', 'VARCHAR(255) NULL DEFAULT NULL COMMENT ''分类简介描述'' AFTER `icon`');
CALL `__yolo_add_column_if_missing`('categories', 'sort_order', 'INT NOT NULL DEFAULT 0 COMMENT ''排序权重（数值越小越靠前）'' AFTER `description`');

-- articles
CALL `__yolo_add_column_if_missing`('articles', 'status', 'TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT ''文章状态：0 草稿 / 1 已发布 / 2 已归档'' AFTER `cover_image`');
CALL `__yolo_add_column_if_missing`('articles', 'is_top', 'TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''是否置顶展示'' AFTER `status`');
CALL `__yolo_add_column_if_missing`('articles', 'published_at', 'DATETIME NULL DEFAULT NULL COMMENT ''正式发布时间'' AFTER `is_top`');
CALL `__yolo_add_column_if_missing`('articles', 'word_count', 'INT UNSIGNED NOT NULL DEFAULT 0 COMMENT ''正文统计字数'' AFTER `published_at`');

-- routes
CALL `__yolo_add_column_if_missing`('routes', 'category_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''关联分类雪花 ID（替代 JSON_EXTRACT）'' AFTER `component`');
CALL `__yolo_add_column_if_missing`('routes', 'sort_order', 'INT NOT NULL DEFAULT 0 COMMENT ''菜单排序权重'' AFTER `parent_id`');
CALL `__yolo_add_column_if_missing`('routes', 'is_enabled', 'TINYINT(1) NOT NULL DEFAULT 1 COMMENT ''是否启用下发'' AFTER `sort_order`');

-- ============================================================================
-- Step 3: 全库主键与外键无损升级为 BIGINT UNSIGNED（移除 AUTO_INCREMENT，保留所有旧 ID）
-- ============================================================================
-- users
CALL `__yolo_modify_column_if_exists`('users', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''用户分布式雪花 ID（非自增防遍历）''');

-- categories
CALL `__yolo_modify_column_if_exists`('categories', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''分类分布式雪花 ID（非自增）''');

-- tags
CALL `__yolo_modify_column_if_exists`('tags', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''标签分布式雪花 ID（非自增）''');

-- articles
CALL `__yolo_modify_column_if_exists`('articles', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''文章分布式雪花 ID（非自增防遍历）''');
CALL `__yolo_modify_column_if_exists`('articles', 'user_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''文章作者雪花 ID''');
CALL `__yolo_modify_column_if_exists`('articles', 'category_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''文章分类雪花 ID''');

-- article_tags
CALL `__yolo_modify_column_if_exists`('article_tags', 'article_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''文章雪花 ID''');
CALL `__yolo_modify_column_if_exists`('article_tags', 'tag_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''标签雪花 ID''');

-- favorites
CALL `__yolo_modify_column_if_exists`('favorites', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''收藏记录分布式雪花 ID（非自增）''');
CALL `__yolo_modify_column_if_exists`('favorites', 'user_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''收藏用户雪花 ID''');
CALL `__yolo_modify_column_if_exists`('favorites', 'article_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''收藏文章雪花 ID''');

-- routes
CALL `__yolo_modify_column_if_exists`('routes', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''路由分布式雪花 ID（非自增）''');
CALL `__yolo_modify_column_if_exists`('routes', 'category_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''关联分类雪花 ID（替代 JSON_EXTRACT）''');
CALL `__yolo_modify_column_if_exists`('routes', 'parent_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''父级路由雪花 ID''');

-- comments（如已存在则同步升级）
CALL `__yolo_modify_column_if_exists`('comments', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''评论分布式雪花 ID（非自增）''');
CALL `__yolo_modify_column_if_exists`('comments', 'article_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''所属文章雪花 ID''');
CALL `__yolo_modify_column_if_exists`('comments', 'user_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''评论者雪花 ID''');
CALL `__yolo_modify_column_if_exists`('comments', 'root_comment_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''所属一级评论雪花 ID''');
CALL `__yolo_modify_column_if_exists`('comments', 'reply_to_user_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''被回复用户雪花 ID''');

-- notifications（如已存在则同步升级）
CALL `__yolo_modify_column_if_exists`('notifications', 'id', 'BIGINT UNSIGNED NOT NULL COMMENT ''通知分布式雪花 ID（非自增）''');
CALL `__yolo_modify_column_if_exists`('notifications', 'from_user_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''发送者用户雪花 ID''');
CALL `__yolo_modify_column_if_exists`('notifications', 'to_user_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''接收者用户雪花 ID''');
CALL `__yolo_modify_column_if_exists`('notifications', 'comment_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''关联评论雪花 ID''');
CALL `__yolo_modify_column_if_exists`('notifications', 'article_id', 'BIGINT UNSIGNED NULL DEFAULT NULL COMMENT ''关联文章雪花 ID''');
CALL `__yolo_modify_column_if_exists`('notifications', 'target_id', 'BIGINT UNSIGNED NOT NULL COMMENT ''目标实体雪花 ID''');

-- ============================================================================
-- Step 4: 存量历史数据安全回填
-- ============================================================================
-- 4.1 从 routes.meta.categoryId 回填显式索引列 routes.category_id
UPDATE `routes`
SET `category_id` = CAST(JSON_UNQUOTE(JSON_EXTRACT(`meta`, '$.categoryId')) AS UNSIGNED)
WHERE `category_id` IS NULL
  AND JSON_EXTRACT(`meta`, '$.categoryId') IS NOT NULL
  AND JSON_UNQUOTE(JSON_EXTRACT(`meta`, '$.categoryId')) REGEXP '^[0-9]+$';

-- 4.2 修正历史种子数据中 tags 后台菜单 role=3 与后端权限 role<=2 不一致的问题
UPDATE `routes`
SET `role` = 2
WHERE `path` = 'tags'
  AND JSON_UNQUOTE(JSON_EXTRACT(`meta`, '$.type')) = 'admin'
  AND `role` = 3;

-- 4.3 为存量已发布文章回填 published_at 与 word_count
UPDATE `articles`
SET `published_at` = `created_at`
WHERE `published_at` IS NULL
  AND `status` = 1;

UPDATE `articles`
SET `word_count` = CHAR_LENGTH(`content`)
WHERE `word_count` = 0
  AND `content` IS NOT NULL;

-- ============================================================================
-- Step 5: 幂等补建 14+ 高频复合与覆盖索引
-- ============================================================================
CALL `__yolo_add_index_if_missing`('users', 'idx_users_role_deleted_created', 'INDEX `idx_users_role_deleted_created` (`role`, `deleted_at`, `created_at`)');
CALL `__yolo_add_index_if_missing`('categories', 'idx_categories_sort', 'INDEX `idx_categories_sort` (`sort_order`, `id`)');
CALL `__yolo_add_index_if_missing`('tags', 'idx_tags_builtin_created', 'INDEX `idx_tags_builtin_created` (`is_builtin`, `created_at`)');
CALL `__yolo_add_index_if_missing`('articles', 'idx_articles_status_created', 'INDEX `idx_articles_status_created` (`status`, `created_at`, `id`)');
CALL `__yolo_add_index_if_missing`('articles', 'idx_articles_status_top_created', 'INDEX `idx_articles_status_top_created` (`status`, `is_top`, `created_at`, `id`)');
CALL `__yolo_add_index_if_missing`('articles', 'idx_articles_status_view', 'INDEX `idx_articles_status_view` (`status`, `view_count`, `id`)');
CALL `__yolo_add_index_if_missing`('articles', 'idx_articles_category_created', 'INDEX `idx_articles_category_created` (`category_id`, `status`, `created_at`, `id`)');
CALL `__yolo_add_index_if_missing`('articles', 'idx_articles_user_created', 'INDEX `idx_articles_user_created` (`user_id`, `created_at`, `id`)');
CALL `__yolo_add_index_if_missing`('article_tags', 'idx_article_tags_tag_article', 'INDEX `idx_article_tags_tag_article` (`tag_id`, `article_id`)');
CALL `__yolo_add_index_if_missing`('favorites', 'uk_favorites_user_article', 'UNIQUE INDEX `uk_favorites_user_article` (`user_id`, `article_id`)');
CALL `__yolo_add_index_if_missing`('favorites', 'idx_favorites_user_created', 'INDEX `idx_favorites_user_created` (`user_id`, `created_at`, `id`)');
CALL `__yolo_add_index_if_missing`('favorites', 'idx_favorites_article', 'INDEX `idx_favorites_article` (`article_id`)');
CALL `__yolo_add_index_if_missing`('routes', 'uk_routes_category_id', 'UNIQUE INDEX `uk_routes_category_id` (`category_id`)');
CALL `__yolo_add_index_if_missing`('routes', 'idx_routes_role_enabled_sort', 'INDEX `idx_routes_role_enabled_sort` (`role`, `is_enabled`, `parent_id`, `sort_order`, `id`)');
CALL `__yolo_add_index_if_missing`('routes', 'idx_routes_parent_id', 'INDEX `idx_routes_parent_id` (`parent_id`)');
CALL `__yolo_add_index_if_missing`('comments', 'idx_comments_article_level_top', 'INDEX `idx_comments_article_level_top` (`article_id`, `level`, `is_top`, `created_at`)');
CALL `__yolo_add_index_if_missing`('comments', 'idx_comments_user_id', 'INDEX `idx_comments_user_id` (`user_id`)');
CALL `__yolo_add_index_if_missing`('comments', 'idx_comments_root', 'INDEX `idx_comments_root` (`root_comment_id`, `created_at`)');
CALL `__yolo_add_index_if_missing`('notifications', 'idx_notifications_receiver_read_created', 'INDEX `idx_notifications_receiver_read_created` (`to_user_id`, `is_read`, `created_at`)');
CALL `__yolo_add_index_if_missing`('notifications', 'idx_notifications_article', 'INDEX `idx_notifications_article` (`article_id`)');
CALL `__yolo_add_index_if_missing`('notifications', 'idx_notifications_comment', 'INDEX `idx_notifications_comment` (`comment_id`)');

-- ============================================================================
-- Step 6: 全库采用「逻辑外键」策略，不再重建任何物理 FOREIGN KEY（Step 1 已清除旧外键）
-- ============================================================================

-- ============================================================================
-- Step 7: 清理临时辅助存储过程并恢复外键检查
-- ============================================================================
DROP PROCEDURE IF EXISTS `__yolo_drop_table_fks`;
DROP PROCEDURE IF EXISTS `__yolo_add_column_if_missing`;
DROP PROCEDURE IF EXISTS `__yolo_modify_column_if_exists`;
DROP PROCEDURE IF EXISTS `__yolo_add_index_if_missing`;
DROP PROCEDURE IF EXISTS `__yolo_add_fk_if_missing`;

SET FOREIGN_KEY_CHECKS = 1;
