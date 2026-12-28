INSERT INTO "favorites" ("id", "user_id", "article_id", "created_at", "updated_at") VALUES
  (1, 1, 1, '2026-03-02 18:04:35', '2026-03-02 18:04:35')
ON CONFLICT DO NOTHING;

INSERT INTO "favorites" ("id", "user_id", "article_id", "created_at", "updated_at") VALUES
  (2, 1, 7, '2026-03-03 16:56:04', '2026-03-03 16:56:04')
ON CONFLICT DO NOTHING;
