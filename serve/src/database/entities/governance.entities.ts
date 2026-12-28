/**
 * @fileoverview 后台治理域实体定义（数据字典类型、字典明细、全站系统配置、操作审计日志，共 4 张表）
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn
} from 'typeorm';
import type { EntityId } from '../../common/types';
import {
  requiredSnowflakeTransformer,
  SnowflakePrimaryBaseEntity,
  snowflakeStringTransformer
} from './snowflake-base.entity';

/**
 * 18. 数据字典类型实体（表：`dict_types`）
 */
@Entity({ name: 'dict_types' })
@Index('idx_dict_types_enabled_sort', ['isEnabled', 'sortOrder', 'id'])
export class DictTypeEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 64 })
  name!: string;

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

  @OneToMany(() => DictItemEntity, (item) => item.dictType, {
    createForeignKeyConstraints: false
  })
  items?: DictItemEntity[];
}

/**
 * 19. 数据字典明细实体（表：`dict_items`）
 */
@Entity({ name: 'dict_items' })
@Unique('uk_dict_items_type_value', ['dictTypeId', 'value'])
@Index('idx_dict_items_type_sort', ['dictTypeId', 'isEnabled', 'sortOrder', 'id'])
export class DictItemEntity extends SnowflakePrimaryBaseEntity {
  @Column({
    type: 'bigint',
    name: 'dict_type_id',
    transformer: requiredSnowflakeTransformer
  })
  dictTypeId!: EntityId;

  @Column({ type: 'varchar', length: 64 })
  label!: string;

  @Column({ type: 'varchar', length: 64 })
  value!: string;

  @Column({ type: 'varchar', length: 32, default: 'default' })
  color!: string;

  @Column({ type: 'boolean', name: 'is_default', default: false })
  isDefault!: boolean;

  @Column({ type: 'boolean', name: 'is_builtin', default: false })
  isBuiltin!: boolean;

  @Column({ type: 'boolean', name: 'is_enabled', default: true })
  isEnabled!: boolean;

  @Column({ type: 'int', name: 'sort_order', default: 0 })
  sortOrder!: number;

  @Column({ type: 'varchar', length: 255, default: '' })
  remark!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;

  @ManyToOne(() => DictTypeEntity, (dictType) => dictType.items, {
    createForeignKeyConstraints: false
  })
  @JoinColumn({ name: 'dict_type_id' })
  dictType?: DictTypeEntity;
}

/**
 * 20. 全站系统配置键值实体（表：`site_settings`）
 */
@Entity({ name: 'site_settings' })
export class SiteSettingEntity {
  @PrimaryColumn({ type: 'varchar', length: 64, name: 'setting_key' })
  settingKey!: string;

  @Column({ type: 'varchar', length: 512, name: 'setting_value' })
  settingValue!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  description!: string;

  @Column({
    type: 'bigint',
    name: 'updated_by',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  updatedBy!: EntityId | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * 21. 操作审计日志实体（表：`operation_logs`，不可变硬记录 + 5 组复合索引）
 */
@Entity({ name: 'operation_logs' })
@Index('idx_oplog_created_id', ['createdAt', 'id'])
@Index('idx_oplog_operator_created', ['operatorId', 'createdAt'])
@Index('idx_oplog_module_action_created', ['module', 'action', 'createdAt'])
@Index('idx_oplog_status_created', ['status', 'createdAt'])
@Index('idx_oplog_request_id', ['requestId'])
export class OperationLogEntity extends SnowflakePrimaryBaseEntity {
  @Column({ type: 'varchar', length: 64, name: 'request_id', default: '' })
  requestId!: string;

  @Column({
    type: 'bigint',
    name: 'operator_id',
    nullable: true,
    default: null,
    transformer: snowflakeStringTransformer
  })
  operatorId!: EntityId | null;

  @Column({ type: 'varchar', length: 64, name: 'operator_name', default: 'anonymous' })
  operatorName!: string;

  @Column({ type: 'smallint', name: 'operator_role', nullable: true, default: null })
  operatorRole!: number | null;

  @Column({ type: 'varchar', length: 32 })
  module!: string;

  @Column({ type: 'varchar', length: 64 })
  action!: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  description!: string;

  @Column({ type: 'varchar', length: 32, name: 'target_type', nullable: true, default: null })
  targetType!: string | null;

  @Column({ type: 'varchar', length: 128, name: 'target_id', nullable: true, default: null })
  targetId!: string | null;

  @Column({ type: 'varchar', length: 10, name: 'http_method' })
  httpMethod!: string;

  @Column({ type: 'varchar', length: 255, name: 'request_path' })
  requestPath!: string;

  @Column({ type: 'jsonb', name: 'request_params', nullable: true, default: null })
  requestParams!: Record<string, unknown> | null;

  /** 执行状态：1 成功 / 0 失败 */
  @Column({ type: 'smallint', default: 1 })
  status!: number;

  @Column({ type: 'varchar', length: 16, name: 'error_code', nullable: true, default: null })
  errorCode!: string | null;

  @Column({ type: 'varchar', length: 255, name: 'error_message', nullable: true, default: null })
  errorMessage!: string | null;

  @Column({ type: 'varchar', length: 64, default: '' })
  ip!: string;

  @Column({ type: 'varchar', length: 500, name: 'user_agent', default: '' })
  userAgent!: string;

  @Column({ type: 'int', name: 'duration_ms', default: 0 })
  durationMs!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;
}
