/**
 * @fileoverview 社交互动、站内信通知、一对一私聊与系统公告域实体定义（共 7 张表）
 */
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
  UpdateDateColumn
} from 'typeorm';
import type { EntityId } from '../../common/types';
import { ArticleEntity } from './content.entities';
import { UserEntity } from './rbac.entities';
import {
  requiredSnowflakeTransformer,
  SnowflakePrimaryBaseEntity,
  snowflakeStringTransformer
} from './snowflake-base.entity';

/**
 * 11. 评论实体（表：`comments`，支持一级评论/二级回复、最多 3 张附图 JSONB、互斥置顶与软删除）
 */
@Entity({ name: 'comments' })
@Index('idx_comments_article_status_top', ['articleId', 'level', 'status', 'isTop', 'createdAt'])
@Index('idx_comments_article_hot', [
  'articleId',
  'level',
  'status',
  'isTop',
  'likeCount',
  'createdAt'
])
@Index('idx_comments_root_status_created', ['rootCommentId', 'level', 'status', 'createdAt', 'id'])
@Index('idx_comments_user', ['userId', 'createdAt'])
export class CommentEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'article_id',
    transformer: requiredSnowflakeTransformer
  })
  articleId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'user_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  userId!: EntityId | null;

  /** 层级：1 一级评论 / 2 二级回复 */
  @Column({ type: 'smallint' })
  level!: number;

  @Column({
    type: 'bigint',
    name: 'root_comment_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  rootCommentId!: EntityId | null;

  @Column({
    type: 'bigint',
    name: 'parent_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  parentId!: EntityId | null;

  @Column({
    type: 'bigint',
    name: 'reply_to_user_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  replyToUserId!: EntityId | null;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'jsonb', nullable: true, default: null })
  images!: string[] | null;

  @Column({ type: 'boolean', name: 'is_top', default: false })
  isTop!: boolean;

  @Column({ type: 'int', name: 'like_count', default: 0 })
  likeCount!: number;

  @Column({ type: 'int', name: 'reply_count', default: 0 })
  replyCount!: number;

  /** 状态：1 正常展示 / 0 管理员隐藏 */
  @Column({ type: 'smallint', default: 1 })
  status!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => ArticleEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'article_id' })
  article?: ArticleEntity | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'reply_to_user_id' })
  replyToUser?: UserEntity | null;
}

/**
 * 12. 评论点赞关联实体（表：`comment_likes`）
 */
@Entity({ name: 'comment_likes' })
@Unique('uk_comment_like_user', ['commentId', 'userId'])
@Index('idx_comment_likes_user', ['userId', 'createdAt'])
export class CommentLikeEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'comment_id',
    transformer: requiredSnowflakeTransformer
  })
  commentId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'user_id',
    transformer: requiredSnowflakeTransformer
  })
  userId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;
}

/**
 * 13. 站内信通知实体（表：`notifications`，支持 7 类互动与系统通知）
 */
@Entity({ name: 'notifications' })
@Index('idx_notifications_to_read_type_created', ['toUserId', 'isRead', 'type', 'createdAt'])
export class NotificationEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'from_user_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  fromUserId!: EntityId | null;

  @Column({
    type: 'bigint',
    name: 'to_user_id',
    transformer: requiredSnowflakeTransformer
  })
  toUserId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'comment_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  commentId!: EntityId | null;

  @Column({
    type: 'bigint',
    name: 'article_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  articleId!: EntityId | null;

  @Column({ type: 'smallint' })
  type!: number;

  @Column({ type: 'varchar', length: 120, default: '' })
  title!: string;

  @Column({ type: 'varchar', length: 500, nullable: true, default: null })
  content!: string | null;

  @Column({ type: 'smallint', name: 'target_type' })
  targetType!: number;

  @Column({
    type: 'bigint',
    name: 'target_id',
    transformer: requiredSnowflakeTransformer
  })
  targetId!: EntityId;

  @Column({ type: 'jsonb', nullable: true, default: null })
  extra!: Record<string, unknown> | null;

  /** 是否已读：0 未读 / 1 已读（保留整型以 100% 兼容前端既有数值比较） */
  @Column({ type: 'smallint', name: 'is_read', default: 0 })
  isRead!: number;

  @Column({ type: 'timestamptz', name: 'read_at', nullable: true, default: null })
  readAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'from_user_id' })
  sender?: UserEntity | null;

  @ManyToOne(() => ArticleEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'article_id' })
  article?: ArticleEntity | null;
}

/**
 * 14. 一对一私聊规范会话实体（表：`dm_conversations`，`user_low_id < user_high_id` 唯一规范对）
 */
@Entity({ name: 'dm_conversations' })
@Unique('uk_dm_pair', ['userLowId', 'userHighId'])
@Index('idx_dm_conv_low_last', ['userLowId', 'lastMessageAt'])
@Index('idx_dm_conv_high_last', ['userHighId', 'lastMessageAt'])
export class DmConversationEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'user_low_id',
    transformer: requiredSnowflakeTransformer
  })
  userLowId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'user_high_id',
    transformer: requiredSnowflakeTransformer
  })
  userHighId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'last_message_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  lastMessageId!: EntityId | null;

  @Column({ type: 'varchar', length: 200, name: 'last_message_preview', default: '' })
  lastMessagePreview!: string;

  @Column({ type: 'timestamptz', name: 'last_message_at', nullable: true, default: null })
  lastMessageAt!: Date | null;

  @Column({ type: 'int', name: 'user_low_unread', default: 0 })
  userLowUnread!: number;

  @Column({ type: 'int', name: 'user_high_unread', default: 0 })
  userHighUnread!: number;

  @Column({ type: 'timestamptz', name: 'user_low_cleared_at', nullable: true, default: null })
  userLowClearedAt!: Date | null;

  @Column({ type: 'timestamptz', name: 'user_high_cleared_at', nullable: true, default: null })
  userHighClearedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_low_id' })
  userLow?: UserEntity;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_high_id' })
  userHigh?: UserEntity;
}

/**
 * 15. 私聊消息明细实体（表：`dm_messages`，支持雪花 `beforeId` 游标分页与单边删除）
 */
@Entity({ name: 'dm_messages' })
@Index('idx_dm_msg_conv_id', ['conversationId', 'id'])
@Index('idx_dm_msg_conv_created', ['conversationId', 'createdAt', 'id'])
@Index('idx_dm_msg_receiver_read', ['receiverId', 'isRead', 'createdAt'])
export class DmMessageEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'conversation_id',
    transformer: requiredSnowflakeTransformer
  })
  conversationId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'sender_id',
    transformer: requiredSnowflakeTransformer
  })
  senderId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'receiver_id',
    transformer: requiredSnowflakeTransformer
  })
  receiverId!: EntityId;

  @Column({ type: 'varchar', length: 1000 })
  content!: string;

  @Column({ type: 'boolean', name: 'is_read', default: false })
  isRead!: boolean;

  @Column({ type: 'timestamptz', name: 'read_at', nullable: true, default: null })
  readAt!: Date | null;

  @Column({ type: 'boolean', name: 'deleted_by_sender', default: false })
  deletedBySender!: boolean;

  @Column({ type: 'boolean', name: 'deleted_by_receiver', default: false })
  deletedByReceiver!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'sender_id' })
  sender?: UserEntity;
}

/**
 * 16. 系统公告实体（表：`announcements`）
 */
@Entity({ name: 'announcements' })
@Index('idx_announcements_active_window', [
  'status',
  'isPinned',
  'startsAt',
  'expiresAt',
  'publishedAt'
])
export class AnnouncementEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  summary!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', length: 16, default: 'info' })
  level!: 'info' | 'warning' | 'important' | string;

  @Column({ type: 'varchar', length: 16, name: 'display_mode', default: 'banner' })
  displayMode!: 'banner' | 'modal' | 'both' | string;

  @Column({ type: 'boolean', name: 'is_pinned', default: false })
  isPinned!: boolean;

  /** 状态：0 草稿 / 1 已发布 / 2 已下线 */
  @Column({ type: 'smallint', default: 0 })
  status!: number;

  @Column({ type: 'timestamptz', name: 'published_at', nullable: true, default: null })
  publishedAt!: Date | null;

  @Column({ type: 'timestamptz', name: 'starts_at', nullable: true, default: null })
  startsAt!: Date | null;

  @Column({ type: 'timestamptz', name: 'expires_at', nullable: true, default: null })
  expiresAt!: Date | null;

  @Column({
    type: 'bigint',
    name: 'publisher_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  publisherId!: EntityId | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'publisher_id' })
  publisher?: UserEntity | null;
}

/**
 * 17. 系统公告用户已读回执与单边删除实体（表：`announcement_reads`）
 */
@Entity({ name: 'announcement_reads' })
@Unique('uk_announcement_read_user', ['announcementId', 'userId'])
@Index('idx_announcement_reads_user', ['userId', 'readAt'])
export class AnnouncementReadEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'announcement_id',
    transformer: requiredSnowflakeTransformer
  })
  announcementId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'user_id',
    transformer: requiredSnowflakeTransformer
  })
  userId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'read_at' })
  readAt!: Date;

  @Column({ type: 'boolean', name: 'is_deleted', default: false })
  isDeleted!: boolean;
}

/**
 * 18. 好友申请流转实体（表：`friend_requests`，部分唯一索引防重复待处理申请）
 */
@Entity({ name: 'friend_requests' })
@Index('idx_friend_req_to_status_created', ['toUserId', 'status', 'createdAt', 'id'])
@Index('idx_friend_req_from_status_created', ['fromUserId', 'status', 'createdAt', 'id'])
export class FriendRequestEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'from_user_id',
    transformer: requiredSnowflakeTransformer
  })
  fromUserId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'to_user_id',
    transformer: requiredSnowflakeTransformer
  })
  toUserId!: EntityId;

  @Column({ type: 'varchar', length: 200, default: '' })
  message!: string;

  /** 状态：0 待处理 / 1 已同意 / 2 已拒绝 / 3 已撤回 */
  @Column({ type: 'smallint', default: 0 })
  status!: number;

  @Column({ type: 'timestamptz', name: 'handled_at', nullable: true, default: null })
  handledAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'from_user_id' })
  fromUser?: UserEntity | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'to_user_id' })
  toUser?: UserEntity | null;
}

/**
 * 19. 双向确认好友关系实体（表：`friendships`，规范对 `user_low_id < user_high_id` 单行存储）
 */
@Entity({ name: 'friendships' })
@Unique('uk_friendships_pair', ['userLowId', 'userHighId'])
@Index('idx_friendships_high', ['userHighId', 'createdAt', 'id'])
export class FriendshipEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'user_low_id',
    transformer: requiredSnowflakeTransformer
  })
  userLowId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'user_high_id',
    transformer: requiredSnowflakeTransformer
  })
  userHighId!: EntityId;

  @Column({ type: 'varchar', length: 64, name: 'remark_by_low', default: '' })
  remarkByLow!: string;

  @Column({ type: 'varchar', length: 64, name: 'remark_by_high', default: '' })
  remarkByHigh!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_low_id' })
  userLow?: UserEntity | null;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_high_id' })
  userHigh?: UserEntity | null;
}
