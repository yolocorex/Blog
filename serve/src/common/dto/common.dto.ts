/**
 * @fileoverview 跨模块通用请求 DTO 与自定义 `class-validator` 雪花 ID / 紧凑日期区间校验装饰器
 */
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Max,
  Min,
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions
} from 'class-validator';
import { ENTITY_ID_REGEX } from '../snowflake/id-generator';
import type { EntityId } from '../types';

/**
 * 纯函数：校验 `YYYYMMDD` 8 位字符串是否为真实存在的公历日期（严格拦截 2月30日 等非法日期）
 *
 * @param str 8 位日期字符串
 * @returns 合法公历日期返回 true
 */
export function isValidYmd(str: string): boolean {
  if (!/^\d{8}$/.test(str)) return false;
  const year = Number(str.slice(0, 4));
  const month = Number(str.slice(4, 6));
  const day = Number(str.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * 自定义 class-validator 装饰器：校验字符串或数字值是否符合 64-bit 正整数雪花 ID 规范（ADR-002）
 *
 * @param validationOptions 可选自定义错误提示配置
 */
export function IsSnowflakeId(validationOptions?: ValidationOptions) {
  return function registerSnowflakeValidator(target: object, propertyName: string): void {
    registerDecorator({
      name: 'isSnowflakeId',
      target: target.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string' && typeof value !== 'number') return false;
          return ENTITY_ID_REGEX.test(String(value));
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} 必须是合法的雪花 ID 字符串`;
        }
      }
    });
  };
}

/**
 * 自定义 class-validator 装饰器：可选筛选雪花 ID（兼容空字符串 `''`、`'0'` 或逗号分隔的多标签雪花 ID）
 */
export function IsOptionalFilterId(
  options: { allowCommaSeparated?: boolean } = {},
  validationOptions?: ValidationOptions
) {
  return function registerOptionalFilterIdValidator(target: object, propertyName: string): void {
    registerDecorator({
      name: 'isOptionalFilterId',
      target: target.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (
            value === undefined ||
            value === null ||
            value === '' ||
            value === '0' ||
            value === 0
          ) {
            return true;
          }
          const raw = String(value).trim();
          if (raw === '' || raw === '0') return true;
          if (options.allowCommaSeparated && raw.includes(',')) {
            return raw
              .split(',')
              .map((part) => part.trim())
              .filter(Boolean)
              .every((part) => ENTITY_ID_REGEX.test(part));
          }
          return ENTITY_ID_REGEX.test(raw);
        },
        defaultMessage(): string {
          return '筛选 ID 格式不合法';
        }
      }
    });
  };
}

/**
 * 自定义 class-validator 装饰器：校验 `YYYYMMDD,YYYYMMDD` 紧凑日期区间并确保结束日期不早于开始日期
 */
export function IsCompactDateRange(fieldLabel = '日期范围', validationOptions?: ValidationOptions) {
  return function registerCompactDateRangeValidator(target: object, propertyName: string): void {
    registerDecorator({
      name: 'isCompactDateRange',
      target: target.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null || value === '') return true;
          if (typeof value !== 'string') return false;
          if (!/^\d{8},\s*\d{8}$/.test(value)) return false;
          const [startStr, endStr] = value.split(/\s*,\s*/);
          if (!startStr || !endStr || !isValidYmd(startStr) || !isValidYmd(endStr)) {
            return false;
          }
          return endStr >= startStr;
        },
        defaultMessage(args: ValidationArguments): string {
          const val = args.value;
          if (typeof val === 'string' && /^\d{8},\s*\d{8}$/.test(val)) {
            const [s, e] = val.split(/\s*,\s*/);
            if (!s || !e || !isValidYmd(s) || !isValidYmd(e)) {
              return '包含无效的日期';
            }
            if (e < s) {
              return '结束日期不能早于开始日期';
            }
          }
          return `${fieldLabel}格式应为"YYYYMMDD,YYYYMMDD"`;
        }
      }
    });
  };
}

/**
 * 标准页码分页查询基类 DTO
 */
export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageNum 必须是正整数' })
  @Min(1, { message: 'pageNum 最小为 1' })
  pageNum?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须是正整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(100, { message: 'pageSize 单页最大不能超过 100' })
  pageSize?: number = 10;
}

/**
 * 批量雪花 ID 操作请求体 DTO（强制单次上限 100 条，防大事务锁表）
 */
export class BatchIdsDto {
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item: unknown) => String(item).trim()) : value
  )
  @IsArray({ message: 'ids 必须是数组' })
  @ArrayMinSize(1, { message: 'ids 至少包含 1 个目标 ID' })
  @ArrayMaxSize(100, { message: '单次批量操作最多不能超过 100 条' })
  @IsSnowflakeId({ each: true, message: 'ids 中包含非法的雪花 ID' })
  ids!: EntityId[];
}
