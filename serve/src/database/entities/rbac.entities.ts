/**
 * @fileoverview RBAC 角色、用户、动态三级菜单路由与角色路由关联实体定义（4 张核心权限表）
 * @description
 *   严格遵循 ADR-003 全库逻辑外键红线：所有 `@ManyToOne` / `@OneToMany` / `@ManyToMany` 关联
 *   均通过全局 `createForeignKeyConstraints: false` 禁用物理外键，级联清理在 `TransactionService` 事务内显式执行。
 */
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn
} from 'typeorm';
import type { EntityId } from '../../common/types';
import {
  requiredSnowflakeTransformer,
  SnowflakePrimaryBaseEntity,
  snowflakeStringTransformer
} from './snowflake-base.entity';

/**
 * 1. RBAC 角色定义实体（表：`roles`）
 */
@Entity({ name: 'roles' })
@Index('idx_roles_enabled_sort', ['isEnabled', 'sortOrder', 'id'])
export class RoleEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 32, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 64 })
  name!: string;

  @Column({ type: 'smallint', default: 3, unique: true })
  level!: number;

  @Column({ type: 'varchar', length: 16, name: 'data_scope', default: 'SELF' })
  dataScope!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  description!: string;

  @Column({ type: 'boolean', name: 'is_builtin', default: false })
  isBuiltin!: boolean;

  @Column({ type: 'boolean', name: 'is_enabled', default: true })
  isEnabled!: boolean;

  @Column({ type: 'int', name: 'sort_order', default: 0 })
  sortOrder!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => UserEntity, (user) => user.roleInfo, { createForeignKeyConstraints: false })
  users?: UserEntity[];
}

/**
 * 2. 用户主实体（表：`users`，启用 `@DeleteDateColumn` 软删除）
 */
@Entity({ name: 'users' })
@Index('idx_users_role_id_deleted_created', ['roleId', 'deletedAt', 'createdAt'])
@Index('idx_users_locked_until', ['isLocked', 'lockedUntil'])
export class UserEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  username!: string;

  @Column({ type: 'varchar', length: 128, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 255 })
  password!: string;

  @Column({ type: 'varchar', length: 500, nullable: true, default: null })
  avatar!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, default: null })
  bio!: string | null;

  @Column({ type: 'varchar', length: 255, name: 'github_url', nullable: true, default: null })
  githubUrl!: string | null;

  @Column({ type: 'varchar', length: 255, name: 'gitee_url', nullable: true, default: null })
  giteeUrl!: string | null;

  @Column({
    type: 'bigint',
    name: 'role_id',
    default: '3',
    transformer: requiredSnowflakeTransformer
  })
  roleId!: EntityId;

  @Column({ type: 'boolean', default: false })
  banned!: boolean;

  @Column({ type: 'timestamptz', name: 'banned_until', nullable: true, default: null })
  bannedUntil!: Date | null;

  @Column({ type: 'varchar', length: 255, name: 'ban_reason', nullable: true, default: null })
  banReason!: string | null;

  @Column({ type: 'boolean', name: 'is_locked', default: false })
  isLocked!: boolean;

  @Column({ type: 'varchar', length: 16, name: 'lock_type', nullable: true, default: null })
  lockType!: 'auto' | 'manual' | null;

  @Column({ type: 'timestamptz', name: 'locked_until', nullable: true, default: null })
  lockedUntil!: Date | null;

  @Column({ type: 'varchar', length: 255, name: 'lock_reason', nullable: true, default: null })
  lockReason!: string | null;

  @Column({ type: 'int', name: 'failed_login_attempts', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'timestamptz', name: 'last_login_at', nullable: true, default: null })
  lastLoginAt!: Date | null;

  @Column({ type: 'varchar', length: 64, name: 'last_login_ip', nullable: true, default: null })
  lastLoginIp!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => RoleEntity, (role) => role.users, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'role_id' })
  roleInfo?: RoleEntity;
}

/** 动态路由 meta JSONB 字段结构 */
export interface RouteMetaJson {
  title?: string;
  icon?: string;
  type?: 'admin' | 'category' | 'header' | 'normal' | string;
  categoryId?: EntityId | null;
  hidden?: boolean;
}

/**
 * 3. 动态菜单与路由树实体（表：`routes`，支持最多三级菜单树）
 */
@Entity({ name: 'routes' })
@Index('idx_routes_enabled_sort', ['isEnabled', 'parentId', 'sortOrder', 'id'])
export class RouteEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 128, unique: true })
  path!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  name!: string;

  @Column({ type: 'varchar', length: 64 })
  component!: string;

  @Column({
    type: 'varchar',
    length: 64,
    name: 'permission_code',
    nullable: true,
    default: null,
    unique: true
  })
  permissionCode!: string | null;

  @Column({
    type: 'bigint',
    name: 'category_id',
    nullable: true,
    default: null,
    unique: true,
    transformer: snowflakeStringTransformer
  })
  categoryId!: EntityId | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  meta!: RouteMetaJson;

  @Column({ type: 'varchar', length: 16, name: 'node_type', default: 'menu' })
  nodeType!: 'directory' | 'menu' | 'page' | 'button' | string;

  @Column({
    type: 'bigint',
    name: 'parent_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  parentId!: EntityId | null;

  @Column({ type: 'int', name: 'sort_order', default: 0 })
  sortOrder!: number;

  @Column({ type: 'boolean', name: 'is_enabled', default: true })
  isEnabled!: boolean;

  @Column({ type: 'boolean', name: 'is_builtin', default: false })
  isBuiltin!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * 4. 角色与路由权限多对多关联实体（表：`role_routes`）
 */
@Entity({ name: 'role_routes' })
@Index('idx_role_routes_route_id', ['routeId', 'roleId'])
export class RoleRouteEntity {
  @PrimaryColumn({
    type: 'bigint',
    name: 'role_id',
    transformer: requiredSnowflakeTransformer
  })
  roleId!: EntityId;

  @PrimaryColumn({
    type: 'bigint',
    name: 'route_id',
    transformer: requiredSnowflakeTransformer
  })
  routeId!: EntityId;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;
}
