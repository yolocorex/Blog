-- ============================================================================
-- Migration: 20261219_002_create_operation_logs.sql
-- Purpose  : 新增企业级操作审计日志表 operation_logs（64-bit 非自增雪花 ID + 多维审计索引）
-- ============================================================================

CREATE TABLE IF NOT EXISTS `operation_logs` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '操作日志分布式雪花 ID（非自增）',
  `request_id` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '全链路追踪 ID（对应 X-Request-Id）',
  `operator_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '操作人用户雪花 ID（匿名/登录失败可空）',
  `operator_name` VARCHAR(64) NOT NULL DEFAULT 'anonymous' COMMENT '操作人用户名快照',
  `operator_role` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT '操作人角色等级（1~4）',
  `module` VARCHAR(32) NOT NULL COMMENT '业务模块',
  `action` VARCHAR(64) NOT NULL COMMENT '动作标识',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '人类可读操作摘要',
  `target_type` VARCHAR(32) NULL DEFAULT NULL COMMENT '目标资源类型',
  `target_id` VARCHAR(128) NULL DEFAULT NULL COMMENT '目标资源 ID 或批量摘要',
  `http_method` VARCHAR(10) NOT NULL COMMENT 'HTTP 方法',
  `request_path` VARCHAR(255) NOT NULL COMMENT '请求路径',
  `request_params` JSON NULL DEFAULT NULL COMMENT '深度脱敏截断后的请求入参快照',
  `status` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '执行结果：1 成功 / 0 失败',
  `error_code` VARCHAR(16) NULL DEFAULT NULL COMMENT '失败正交错误码',
  `error_message` VARCHAR(255) NULL DEFAULT NULL COMMENT '失败原因摘要',
  `ip` VARCHAR(64) NOT NULL DEFAULT '' COMMENT '客户端真实 IP',
  `user_agent` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '客户端 User-Agent',
  `duration_ms` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '操作耗时（毫秒）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '操作时间',
  PRIMARY KEY (`id`),
  INDEX `idx_oplog_created_id` (`created_at`, `id`),
  INDEX `idx_oplog_operator_created` (`operator_id`, `created_at`),
  INDEX `idx_oplog_module_action_created` (`module`, `action`, `created_at`),
  INDEX `idx_oplog_status_created` (`status`, `created_at`),
  INDEX `idx_oplog_request_id` (`request_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='企业级业务操作审计日志表';

-- 幂等注册超管专属后台「操作日志」动态菜单路由（role = 1）
INSERT IGNORE INTO `routes`
  (`id`, `path`, `name`, `component`, `category_id`, `meta`, `role`, `parent_id`, `sort_order`, `is_enabled`, `created_at`, `updated_at`)
VALUES
  (18, 'operation-logs', 'operationLogs', 'OperationLogs', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "操作日志"}', 1, NULL, 6, 1, NOW(), NOW());
