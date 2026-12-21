-- ============================================================================
-- Migration: 20261222_013_user_login_lock.sql
-- Purpose  : 为 users 表新增账户锁定禁止登录与防暴力破解失败计数字段及索引
--            1) is_locked / lock_type / locked_until / lock_reason 支持自动阶梯锁定与管理员手动定时/永久锁定
--            2) failed_login_attempts 记录当前连续登录失败次数，供后台风险监测展示
-- Note     : 全库 64-bit 非自增雪花 ID + 逻辑外键（零物理 FOREIGN KEY）+ ROW_FORMAT=DYNAMIC
-- ============================================================================

ALTER TABLE `users`
  ADD COLUMN `is_locked` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否锁定禁止登录（1 锁定 / 0 正常）' AFTER `ban_reason`,
  ADD COLUMN `lock_type` VARCHAR(16) NULL DEFAULT NULL COMMENT '锁定类型：auto 防暴破自动锁定 / manual 管理员手动锁定' AFTER `is_locked`,
  ADD COLUMN `locked_until` DATETIME NULL DEFAULT NULL COMMENT '锁定到期时间（is_locked=1 且为 NULL 表示永久锁定）' AFTER `lock_type`,
  ADD COLUMN `lock_reason` VARCHAR(255) NULL DEFAULT NULL COMMENT '账户锁定原因说明' AFTER `locked_until`,
  ADD COLUMN `failed_login_attempts` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '当前连续登录失败次数' AFTER `lock_reason`,
  ADD INDEX `idx_users_locked_until` (`is_locked`, `locked_until`);
