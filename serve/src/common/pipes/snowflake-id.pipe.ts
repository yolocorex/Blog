/**
 * @fileoverview 路由路径参数 `:id` 64-bit 雪花 ID 校验与字符串归一化管道
 */
import { Injectable, Optional, type ArgumentMetadata, type PipeTransform } from '@nestjs/common';
import { AppError } from '../errors/app.error';
import { isValidEntityId } from '../snowflake/id-generator';
import type { EntityId } from '../types';

@Injectable()
export class SnowflakeIdPipe implements PipeTransform<unknown, EntityId> {
  constructor(@Optional() private readonly label = 'ID') {}

  /**
   * 校验路径或查询参数是否为合法雪花 ID，非法立即抛出 `40000`
   */
  public transform(value: unknown, metadata: ArgumentMetadata): EntityId {
    const normalized = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
    if (!isValidEntityId(normalized)) {
      const paramName = metadata.data || this.label;
      throw AppError.badRequest(`${paramName} 格式不合法`);
    }
    return normalized;
  }
}
