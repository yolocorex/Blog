INSERT INTO "users" ("id", "username", "email", "password", "avatar", "role_id", "banned", "created_at", "updated_at", "deleted_at") VALUES
  (1, 'yolo', '123456789@qq.com', '$2b$10$CjCidCEGjOoz1OWCAHeZvOA1eN6135UxxR8SZ8K6ZGOmoDUAYN6BK', 'https://cdn.jsdelivr.net/gh/LemonSeven-07/cloudImg@master/blog/userImage/f630964e-fd38-434b-912a-68d5db1d7f2a.png', 1, FALSE, '2026-03-02 17:23:30', '2026-03-03 13:33:38', NULL)
ON CONFLICT DO NOTHING;
