INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (1, '前端', 'frontend', 'frontend', '2025-12-03 01:37:35', '2025-12-03 01:37:35')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (2, '后端', 'backend', 'backend', '2025-12-03 01:38:46', '2025-12-03 01:38:46')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (3, '云计算与运维', 'cloud-ops', 'cloud-ops', '2025-12-03 01:39:25', '2025-12-03 01:39:25')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (4, '人工智能', 'ai', 'ai', '2025-12-03 01:39:56', '2025-12-03 01:39:56')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (5, '网络安全', 'cybersecurity', 'cybersecurity', '2025-12-03 01:40:30', '2025-12-03 01:40:30')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (6, 'Android', 'android', 'android', '2025-12-03 01:40:58', '2025-12-03 01:40:58')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (7, 'iOS', 'ios', 'ios', '2025-12-03 01:41:38', '2025-12-03 01:41:38')
ON CONFLICT DO NOTHING;

INSERT INTO "categories" ("id", "name", "slug", "icon", "created_at", "updated_at") VALUES
  (8, '其他', 'other', 'other', '2025-12-03 01:42:07', '2026-01-29 05:14:16')
ON CONFLICT DO NOTHING;
