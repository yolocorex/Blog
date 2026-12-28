/**
 * @fileoverview 内容与用户关系域实体定义（分类、标签、文章、文章标签中间表、收藏夹、用户关注，共 6 张表）
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn
} from 'typeorm';
import type { EntityId } from '../../common/types';
import { UserEntity } from './rbac.entities';
import {
  requiredSnowflakeTransformer,
  SnowflakePrimaryBaseEntity,
  snowflakeStringTransformer
} from './snowflake-base.entity';

/**
 * 5. 文章分类实体（表：`categories`）
 */
@Entity({ name: 'categories' })
@Index('idx_categories_sort', ['sortOrder', 'id'])
export class CategoryEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  name!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  slug!: string;

  @Column({ type: 'varchar', length: 64 })
  icon!: string;

  @Column({ type: 'varchar', length: 255, nullable: true, default: null })
  description!: string | null;

  @Column({ type: 'int', name: 'sort_order', default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => ArticleEntity, (article) => article.category, {
    createForeignKeyConstraints: false
  })
  articles?: ArticleEntity[];
}

/**
 * 6. 文章标签实体（表：`tags`）
 */
@Entity({ name: 'tags' })
@Index('idx_tags_builtin_created', ['isBuiltin', 'createdAt'])
export class TagEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  name!: string;

  @Column({ type: 'boolean', name: 'is_builtin', default: false })
  isBuiltin!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToMany(() => ArticleEntity, (article) => article.tags, {
    createForeignKeyConstraints: false
  })
  articles?: ArticleEntity[];
}

/**
 * 7. 文章主实体（表：`articles`，硬删除 + `status=2` 归档下架 + `status=3/4` 先审后发流）
 */
@Entity({ name: 'articles' })
@Unique('uk_articles_user_title', ['userId', 'title'])
@Index('idx_articles_status_created', ['status', 'createdAt', 'id'])
@Index('idx_articles_status_top_created', ['status', 'isTop', 'createdAt', 'id'])
@Index('idx_articles_status_view', ['status', 'viewCount', 'id'])
@Index('idx_articles_category_created', ['categoryId', 'status', 'createdAt', 'id'])
@Index('idx_articles_user_created', ['userId', 'createdAt', 'id'])
export class ArticleEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'user_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  userId!: EntityId | null;

  @Column({
    type: 'bigint',
    name: 'category_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  categoryId!: EntityId | null;

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 500 })
  summary!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', length: 500, name: 'cover_image', nullable: true, default: null })
  coverImage!: string | null;

  /** 文章状态：0 草稿 / 1 已发布 / 2 已归档 / 3 待审核 / 4 已驳回 */
  @Column({ type: 'smallint', default: 1 })
  status!: number;

  @Column({ type: 'varchar', length: 500, name: 'review_remark', nullable: true, default: null })
  reviewRemark!: string | null;

  @Column({
    type: 'bigint',
    name: 'reviewed_by',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  reviewedBy!: EntityId | null;

  @Column({ type: 'timestamptz', name: 'reviewed_at', nullable: true, default: null })
  reviewedAt!: Date | null;

  @Column({ type: 'boolean', name: 'is_top', default: false })
  isTop!: boolean;

  @Column({ type: 'timestamptz', name: 'published_at', nullable: true, default: null })
  publishedAt!: Date | null;

  @Column({ type: 'int', name: 'word_count', default: 0 })
  wordCount!: number;

  @Column({ type: 'int', name: 'view_count', default: 0 })
  viewCount!: number;

  @Column({ type: 'int', name: 'favorite_count', default: 0 })
  favoriteCount!: number;

  @Column({ type: 'int', name: 'comment_count', default: 0 })
  commentCount!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity | null;

  @ManyToOne(() => CategoryEntity, (category) => category.articles, {
    createForeignKeyConstraints: false
  })
  @JoinColumn({ name: 'category_id' })
  category?: CategoryEntity | null;

  @ManyToMany(() => TagEntity, (tag) => tag.articles, { createForeignKeyConstraints: false })
  @JoinTable({
    name: 'article_tags',
    joinColumn: { name: 'article_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'tag_id', referencedColumnName: 'id' }
  })
  tags?: TagEntity[];
}

/**
 * 8. 文章-标签关联中间表实体（表：`article_tags`）
 */
@Entity({ name: 'article_tags' })
@Index('idx_article_tags_tag_article', ['tagId', 'articleId'])
export class ArticleTagEntity {
  @PrimaryColumn({
    type: 'bigint',
    name: 'article_id',
    transformer: requiredSnowflakeTransformer
  })
  articleId!: EntityId;

  @PrimaryColumn({
    type: 'bigint',
    name: 'tag_id',
    transformer: requiredSnowflakeTransformer
  })
  tagId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * 9. 用户收藏实体（表：`favorites`）
 */
@Entity({ name: 'favorites' })
@Unique('uk_favorites_user_article', ['userId', 'articleId'])
@Index('idx_favorites_user_created', ['userId', 'createdAt', 'id'])
@Index('idx_favorites_article', ['articleId'])
export class FavoriteEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'user_id',
    transformer: requiredSnowflakeTransformer
  })
  userId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'article_id',
    transformer: requiredSnowflakeTransformer
  })
  articleId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => ArticleEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'article_id' })
  article?: ArticleEntity;
}

/**
 * 10. 用户关注关系实体（表：`user_follows`）
 */
@Entity({ name: 'user_follows' })
@Unique('uk_user_follow_pair', ['followerId', 'followingId'])
@Index('idx_user_follows_following', ['followingId', 'createdAt'])
@Index('idx_user_follows_follower', ['followerId', 'createdAt'])
export class UserFollowEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'follower_id',
    transformer: requiredSnowflakeTransformer
  })
  followerId!: EntityId;

  @Column({
    type: 'bigint',
    name: 'following_id',
    transformer: requiredSnowflakeTransformer
  })
  followingId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'follower_id' })
  follower?: UserEntity;

  @ManyToOne(() => UserEntity, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'following_id' })
  following?: UserEntity;
}
