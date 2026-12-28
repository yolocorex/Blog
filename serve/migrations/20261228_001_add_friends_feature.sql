-- PostgreSQL 16 迁移：新增双向确认制好友关系表（friendships）与好友申请流转表（friend_requests）
-- 规范：64 位非自增雪花 BIGINT 主键 + 全库禁用物理外键（逻辑外键 + 复合/部分唯一索引）+ TIMESTAMPTZ

CREATE TABLE IF NOT EXISTS "friend_requests" (
  "id" BIGINT PRIMARY KEY,
  "from_user_id" BIGINT NOT NULL,
  "to_user_id" BIGINT NOT NULL,
  "message" VARCHAR(200) NOT NULL DEFAULT '',
  "status" SMALLINT NOT NULL DEFAULT 0, -- 0 待处理 / 1 已同意 / 2 已拒绝 / 3 已撤回
  "handled_at" TIMESTAMPTZ NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_friend_requests_not_self" CHECK ("from_user_id" <> "to_user_id")
);

COMMENT ON TABLE "friend_requests" IS '好友申请流转表（支持 pending/accepted/rejected/canceled 状态机）';
COMMENT ON COLUMN "friend_requests"."status" IS '状态：0 待处理 / 1 已同意 / 2 已拒绝 / 3 已撤回';

-- 高并发防重：同一对发送方 -> 接收方最多只允许存在一条待处理申请
CREATE UNIQUE INDEX IF NOT EXISTS "uk_friend_req_pending"
  ON "friend_requests" ("from_user_id", "to_user_id")
  WHERE "status" = 0;

CREATE INDEX IF NOT EXISTS "idx_friend_req_to_status_created"
  ON "friend_requests" ("to_user_id", "status", "created_at" DESC, "id" DESC);

CREATE INDEX IF NOT EXISTS "idx_friend_req_from_status_created"
  ON "friend_requests" ("from_user_id", "status", "created_at" DESC, "id" DESC);

DROP TRIGGER IF EXISTS "trg_friend_requests_updated_at" ON "friend_requests";
CREATE TRIGGER "trg_friend_requests_updated_at"
  BEFORE UPDATE ON "friend_requests"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

CREATE TABLE IF NOT EXISTS "friendships" (
  "id" BIGINT PRIMARY KEY,
  "user_low_id" BIGINT NOT NULL,
  "user_high_id" BIGINT NOT NULL,
  "remark_by_low" VARCHAR(64) NOT NULL DEFAULT '',
  "remark_by_high" VARCHAR(64) NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "chk_friendships_canonical_order" CHECK ("user_low_id" < "user_high_id"),
  CONSTRAINT "uk_friendships_pair" UNIQUE ("user_low_id", "user_high_id")
);

COMMENT ON TABLE "friendships" IS '双向确认好友关系表（规范对 user_low_id < user_high_id 单行存储）';
COMMENT ON COLUMN "friendships"."remark_by_low" IS '低位用户为高位好友设置的备注名';
COMMENT ON COLUMN "friendships"."remark_by_high" IS '高位用户为低位好友设置的备注名';

CREATE INDEX IF NOT EXISTS "idx_friendships_high"
  ON "friendships" ("user_high_id", "created_at" DESC, "id" DESC);

DROP TRIGGER IF EXISTS "trg_friendships_updated_at" ON "friendships";
CREATE TRIGGER "trg_friendships_updated_at"
  BEFORE UPDATE ON "friendships"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
