-- ============================================================================
-- Migration: 20261220_004_create_dict_tables.sql
-- Purpose  : 新增企业级数据字典表（dict_types + dict_items）并预置核心系统字典，
--            全 64-bit 非自增雪花 ID、全库逻辑外键（禁用物理 FK）、ROW_FORMAT=DYNAMIC
-- ============================================================================

CREATE TABLE IF NOT EXISTS `dict_types` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '字典类型分布式雪花 ID（非自增）',
  `code` VARCHAR(64) NOT NULL COMMENT '字典编码（唯一，如 article_status）',
  `name` VARCHAR(64) NOT NULL COMMENT '字典中文名称',
  `description` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '字典用途说明',
  `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否系统内置（内置不可删除/改编码）',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序权重（越小越靠前）',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dict_types_code` (`code`),
  INDEX `idx_dict_types_enabled_sort` (`is_enabled`, `sort_order`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC COMMENT='企业级数据字典类型表';

CREATE TABLE IF NOT EXISTS `dict_items` (
  `id` BIGINT UNSIGNED NOT NULL COMMENT '字典项分布式雪花 ID（非自增）',
  `dict_type_id` BIGINT UNSIGNED NOT NULL COMMENT '所属字典类型雪花 ID（逻辑外键 dict_types.id）',
  `label` VARCHAR(64) NOT NULL COMMENT '展示文本',
  `value` VARCHAR(64) NOT NULL COMMENT '字典存储值',
  `color` VARCHAR(32) NOT NULL DEFAULT 'default' COMMENT '前端徽章/Tag 颜色预设或色值',
  `is_default` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否默认项',
  `is_builtin` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否系统内置项（内置不可删除）',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT '排序权重（越小越靠前）',
  `remark` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注说明',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dict_items_type_value` (`dict_type_id`, `value`),
  INDEX `idx_dict_items_type_sort` (`dict_type_id`, `is_enabled`, `sort_order`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC COMMENT='企业级数据字典明细表';

-- 预置 7 组核心系统字典类型
INSERT IGNORE INTO `dict_types`
  (`id`, `code`, `name`, `description`, `is_builtin`, `is_enabled`, `sort_order`)
VALUES
  (1, 'article_status', '文章状态', '文章发布生命周期状态（0 草稿 / 1 已发布 / 2 已归档）', 1, 1, 1),
  (2, 'audit_module', '审计业务模块', '操作审计日志所属业务域分类', 1, 1, 2),
  (3, 'audit_status', '审计执行状态', '操作审计日志成功/失败结果枚举', 1, 1, 3),
  (4, 'http_method', 'HTTP 请求方法', 'API 文档与审计日志请求方法配色枚举', 1, 1, 4),
  (5, 'route_type', '路由菜单类型', '前端动态路由分组与挂载位置类型', 1, 1, 5),
  (6, 'theme_mode', '主题偏好模式', '前端三态主题模式（浅色 / 暗色 / 跟随系统）', 1, 1, 6),
  (7, 'role_level', '角色权限等级', 'RBAC 角色等级展示标签映射（数值越小权限越高）', 1, 1, 7);

-- 预置核心字典项
INSERT IGNORE INTO `dict_items`
  (`id`, `dict_type_id`, `label`, `value`, `color`, `is_default`, `is_builtin`, `is_enabled`, `sort_order`, `remark`)
VALUES
  -- 1. 文章状态
  (101, 1, '草稿', '0', 'default', 0, 1, 1, 1, '仅作者及有权限管理员可见'),
  (102, 1, '已发布', '1', 'success', 1, 1, 1, 2, '前台公开展示'),
  (103, 1, '已归档', '2', 'warning', 0, 1, 1, 3, '下架留存'),

  -- 2. 审计业务模块
  (201, 2, '认证安全', 'auth', 'purple', 0, 1, 1, 1, '登录/登出/注册/重置密码'),
  (202, 2, '用户管理', 'user', 'blue', 0, 1, 1, 2, '资料/角色/封禁/删除'),
  (203, 2, '文章管理', 'article', 'cyan', 0, 1, 1, 3, '增删改/导入导出'),
  (204, 2, '分类管理', 'category', 'geekblue', 0, 1, 1, 4, '分类与路由联动'),
  (205, 2, '标签管理', 'tag', 'cyan', 0, 1, 1, 5, '标签维护'),
  (206, 2, '动态路由', 'route', 'gold', 0, 1, 1, 6, '菜单路由配置'),
  (207, 2, '文件上传', 'upload', 'lime', 0, 1, 1, 7, '图片与附件上传'),
  (208, 2, '审计管理', 'audit', 'magenta', 0, 1, 1, 8, '审计日志归档清理'),
  (209, 2, '角色权限', 'role', 'volcano', 0, 1, 1, 9, 'RBAC 角色与授权'),
  (210, 2, '数据字典', 'dict', 'orange', 0, 1, 1, 10, '字典类型与字典项'),

  -- 3. 审计执行状态
  (301, 3, '成功', '1', 'success', 1, 1, 1, 1, ''),
  (302, 3, '失败', '0', 'error', 0, 1, 1, 2, ''),

  -- 4. HTTP 请求方法
  (401, 4, 'GET', 'GET', 'green', 0, 1, 1, 1, '查询读取'),
  (402, 4, 'POST', 'POST', 'blue', 0, 1, 1, 2, '创建或动作'),
  (403, 4, 'PUT', 'PUT', 'orange', 0, 1, 1, 3, '全量更新'),
  (404, 4, 'PATCH', 'PATCH', 'gold', 0, 1, 1, 4, '局部更新'),
  (405, 4, 'DELETE', 'DELETE', 'red', 0, 1, 1, 5, '删除资源'),

  -- 5. 路由菜单类型
  (501, 5, '后台菜单', 'admin', 'blue', 1, 1, 1, 1, '挂载于 /admin 侧边栏'),
  (502, 5, '分类路由', 'category', 'cyan', 0, 1, 1, 2, '与 categories 强联动'),
  (503, 5, '顶栏导航', 'header', 'purple', 0, 1, 1, 3, '前台顶部导航栏'),
  (504, 5, '普通页面', 'normal', 'default', 0, 1, 1, 4, '前台个人中心等页面'),

  -- 6. 主题偏好模式
  (601, 6, '浅色模式', 'light', 'gold', 0, 1, 1, 1, ''),
  (602, 6, '暗色模式', 'dark', 'geekblue', 0, 1, 1, 2, ''),
  (603, 6, '跟随系统', 'system', 'default', 1, 1, 1, 3, ''),

  -- 7. 角色权限等级
  (701, 7, '超级管理员', '1', 'red', 0, 1, 1, 1, '最高权限'),
  (702, 7, '普通管理员', '2', 'blue', 0, 1, 1, 2, '受限后台权限'),
  (703, 7, '普通用户', '3', 'default', 1, 1, 1, 3, '前台注册用户'),
  (704, 7, '游客', '4', 'default', 0, 1, 1, 4, '未登录访客');
