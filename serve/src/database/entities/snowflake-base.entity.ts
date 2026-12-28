/**
 * @fileoverview TypeORM 64-bit Snowflake BIGINT 字符串转换器与实体公共基类
 * @description
 *   确保 PostgreSQL `BIGINT`（8 字节有符号整数）与 TypeScript `EntityId`（`string`）在读写双向均保持无损字符串，
 *   并在插入前通过 `@BeforeInsert()` 自动签发趋势递增雪花 ID（若调用方显式指定了种子 ID 则保留原值）。
 */
import { BeforeInsert, PrimaryColumn, type ValueTransformer } from 'typeorm';
import { generateId } from '../../common/snowflake/id-generator';
import type { EntityId } from '../../common/types';

/**
 * PostgreSQL BIGINT <-> TypeScript EntityId (string) 无损双向转换器
 */
export const snowflakeStringTransformer: ValueTransformer = {
  to(value: EntityId | number | null | undefined): string | null {
    if (value === null || value === undefined || value === '') return null;
    return String(value);
  },
  from(value: string | number | null | undefined): EntityId | null {
    if (value === null || value === undefined) return null;
    return String(value);
  }
};

/**
 * 非空雪花 ID 转换器（用于主键与非空逻辑外键；当未实例化的纯对象缺省主键时自动兜底生成雪花 ID）
 */
export const requiredSnowflakeTransformer: ValueTransformer = {
  to(value: EntityId | number | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return generateId();
    }
    return String(value);
  },
  from(value: string | number): EntityId {
    return String(value);
  }
};

/**
 * 携带单列 64-bit 分布式雪花主键 `id` 的抽象实体基类
 */
export abstract class SnowflakePrimaryBaseEntity {
  @PrimaryColumn({
    type: 'bigint',
    name: 'id',
    transformer: requiredSnowflakeTransformer
  })
  id!: EntityId;

  @BeforeInsert()
  public ensureSnowflakeId(): void {
    if (!this.id) {
      this.id = generateId();
    } else {
      this.id = String(this.id);
    }
  }
}
