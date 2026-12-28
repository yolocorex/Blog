INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (1, 'frontend', 'frontend', 'ArticleExplorer', NULL, 1, '{"icon": "icon-frontend", "type": "category", "title": "前端", "categoryId": "1"}'::jsonb, 'menu', NULL, 1, TRUE, FALSE, '2025-12-03 01:37:35', '2025-12-03 01:37:35')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (2, 'backend', 'backend', 'ArticleExplorer', NULL, 2, '{"icon": "icon-backend", "type": "category", "title": "后端", "categoryId": "2"}'::jsonb, 'menu', NULL, 2, TRUE, FALSE, '2025-12-03 01:38:46', '2025-12-03 01:38:46')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (3, 'cloud-ops', 'cloudOps', 'ArticleExplorer', NULL, 3, '{"icon": "icon-cloud-ops", "type": "category", "title": "云计算与运维", "categoryId": "3"}'::jsonb, 'menu', NULL, 3, TRUE, FALSE, '2025-12-03 01:39:25', '2025-12-03 01:39:25')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (4, 'ai', 'ai', 'ArticleExplorer', NULL, 4, '{"icon": "icon-ai", "type": "category", "title": "人工智能", "categoryId": "4"}'::jsonb, 'menu', NULL, 4, TRUE, FALSE, '2025-12-03 01:39:56', '2025-12-03 01:39:56')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (5, 'cybersecurity', 'cybersecurity', 'ArticleExplorer', NULL, 5, '{"icon": "icon-cybersecurity", "type": "category", "title": "网络安全", "categoryId": "5"}'::jsonb, 'menu', NULL, 5, TRUE, FALSE, '2025-12-03 01:40:30', '2025-12-03 01:40:30')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (6, 'android', 'android', 'ArticleExplorer', NULL, 6, '{"icon": "icon-android", "type": "category", "title": "Android", "categoryId": "6"}'::jsonb, 'menu', NULL, 6, TRUE, FALSE, '2025-12-03 01:40:58', '2025-12-03 01:40:58')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (7, 'ios', 'ios', 'ArticleExplorer', NULL, 7, '{"icon": "icon-ios", "type": "category", "title": "iOS", "categoryId": "7"}'::jsonb, 'menu', NULL, 7, TRUE, FALSE, '2025-12-03 01:41:38', '2025-12-03 01:41:38')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (8, 'other', 'other', 'ArticleExplorer', NULL, 8, '{"icon": "icon-other", "type": "category", "title": "其他", "categoryId": "8"}'::jsonb, 'menu', NULL, 99, TRUE, FALSE, '2025-12-03 01:42:07', '2026-01-29 05:14:16')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (9, 'notify', 'notify', 'Notify', 'client:notify', NULL, '{"type": "normal", "title": "站内信"}'::jsonb, 'menu', NULL, 10, TRUE, TRUE, '2025-12-03 01:43:09', '2025-12-03 01:43:09')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (10, 'life-notes', 'lifeNotes', 'LifeNotes', NULL, NULL, '{"type": "header", "title": "生活随笔"}'::jsonb, 'menu', NULL, 11, TRUE, TRUE, '2025-12-03 01:43:54', '2025-12-03 01:43:54')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (11, 'dashboard', 'dashboard', 'Dashboard', 'admin:dashboard', NULL, '{"icon": "HomeOutlined", "type": "admin", "title": "首页"}'::jsonb, 'menu', NULL, 1, TRUE, TRUE, '2025-12-03 01:51:05', '2025-12-03 01:51:05')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (12, 'users', 'users', 'Users', 'admin:users', NULL, '{"icon": "UserOutlined", "type": "admin", "title": "用户管理"}'::jsonb, 'menu', NULL, 2, TRUE, TRUE, '2025-12-03 01:53:46', '2025-12-03 01:53:46')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (13, 'articles', 'articles', 'Articles', 'admin:articles', NULL, '{"icon": "FileOutlined", "type": "admin", "title": "文章管理"}'::jsonb, 'menu', NULL, 3, TRUE, TRUE, '2025-12-03 01:54:39', '2025-12-03 01:54:39')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (14, 'profile', 'profile', 'Profile', 'client:profile', NULL, '{"icon": "UserOutlined", "type": "normal", "title": "个人中心"}'::jsonb, 'menu', NULL, 12, TRUE, TRUE, '2025-12-25 01:50:30', '2025-12-25 01:50:30')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (15, 'favorites', 'favorites', 'Favorites', 'client:favorites', NULL, '{"icon": "StarOutlined", "type": "normal", "title": "我的收藏"}'::jsonb, 'menu', NULL, 13, TRUE, TRUE, '2025-12-25 01:51:31', '2025-12-25 01:51:31')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (16, 'tags', 'tags', 'Tags', 'admin:tags', NULL, '{"icon": "TagOutlined", "type": "admin", "title": "标签管理"}'::jsonb, 'menu', NULL, 4, TRUE, TRUE, '2026-01-07 05:17:00', '2026-01-07 05:17:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (17, 'categories', 'categories', 'Categories', 'admin:categories', NULL, '{"icon": "FolderOpenOutlined", "type": "admin", "title": "分类管理"}'::jsonb, 'menu', NULL, 5, TRUE, TRUE, '2026-01-07 05:17:58', '2026-01-07 05:17:58')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (18, 'operation-logs', 'operationLogs', 'OperationLogs', 'admin:audit', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "操作日志"}'::jsonb, 'menu', NULL, 6, TRUE, TRUE, '2026-12-19 23:50:00', '2026-12-19 23:50:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (19, 'roles', 'roles', 'Roles', 'admin:roles', NULL, '{"icon": "SafetyCertificateOutlined", "type": "admin", "title": "角色权限"}'::jsonb, 'menu', NULL, 7, TRUE, TRUE, '2026-12-20 03:30:00', '2026-12-20 03:30:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (20, 'routes', 'routes', 'Routes', 'admin:routes', NULL, '{"icon": "ApartmentOutlined", "type": "admin", "title": "菜单路由"}'::jsonb, 'menu', NULL, 8, TRUE, TRUE, '2026-12-20 03:30:00', '2026-12-20 03:30:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (21, 'dictionaries', 'dictionaries', 'Dictionaries', 'admin:dicts', NULL, '{"icon": "BookOutlined", "type": "admin", "title": "数据字典"}'::jsonb, 'menu', NULL, 9, TRUE, TRUE, '2026-12-20 03:30:00', '2026-12-20 03:30:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (22, 'api-docs', 'apiDocs', 'ApiDocs', 'admin:api-docs', NULL, '{"icon": "ApiOutlined", "type": "admin", "title": "接口文档"}'::jsonb, 'menu', NULL, 10, TRUE, TRUE, '2026-12-20 03:30:00', '2026-12-20 03:30:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (23, 'comments', 'comments', 'Comments', 'admin:comments', NULL, '{"icon": "CommentOutlined", "type": "admin", "title": "评论管理"}'::jsonb, 'menu', NULL, 5, TRUE, TRUE, '2026-12-20 05:20:00', '2026-12-20 05:20:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (24, 'announcements', 'announcements', 'Announcements', 'admin:announcements', NULL, '{"icon": "NotificationOutlined", "type": "admin", "title": "系统公告"}'::jsonb, 'menu', NULL, 6, TRUE, TRUE, '2026-12-20 05:20:00', '2026-12-20 05:20:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (25, 'site-settings', 'siteSettings', 'SiteSettings', 'admin:site-settings', NULL, '{"icon": "BgColorsOutlined", "type": "admin", "title": "外观配置"}'::jsonb, 'menu', NULL, 11, TRUE, TRUE, '2026-12-20 17:08:00', '2026-12-20 17:08:00')
ON CONFLICT DO NOTHING;

INSERT INTO "routes" ("id", "path", "name", "component", "permission_code", "category_id", "meta", "node_type", "parent_id", "sort_order", "is_enabled", "is_builtin", "created_at", "updated_at") VALUES
  (26, 'article-reviews', 'articleReviews', 'ArticleReviews', 'admin:article-reviews', NULL, '{"icon": "AuditOutlined", "type": "admin", "title": "文章审核"}'::jsonb, 'menu', NULL, 4, TRUE, TRUE, '2026-12-21 23:45:00', '2026-12-21 23:45:00')
ON CONFLICT DO NOTHING;
