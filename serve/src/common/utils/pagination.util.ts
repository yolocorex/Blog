/**
 * @fileoverview 分页参数安全裁剪与 `limit + 1` 无锁游标分页构造器
 * @description
 *   高并发列表保护机制：
 *   1. 页码分页强制裁剪 `pageSize <= 100`，防止恶意传入 `pageSize=1000000` 引发慢查询与内存溢出；
 *   2. 滚动流采用 `limit + 1` Keyset 游标算法，无需执行高开销 `COUNT(*)` 即可精准判定 `hasMore`。
 */
import type { CursorPaginatedResult, EntityId } from '../types';

const DEFAULT_PAGE_NUM = 1;
const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

export interface ParsedPagination {
  readonly pageNum: number;
  readonly pageSize: number;
  readonly limit: number;
  readonly offset: number;
}

/**
 * 解析并安全裁剪传统页码分页参数
 *
 * @param query 请求查询对象（支持字符串或数字类型 pageNum / pageSize）
 * @param options 可选默认条数与上限覆写
 * @returns 规范化后的分页参数（含 SQL offset 与 limit）
 */
export function parsePagination(
  query: { pageNum?: number | string; pageSize?: number | string } = {},
  options: { defaultSize?: number; maxSize?: number } = {}
): ParsedPagination {
  const { defaultSize = DEFAULT_PAGE_SIZE, maxSize = MAX_PAGE_SIZE } = options;
  const rawPage = Number.parseInt(String(query.pageNum ?? ''), 10);
  const rawSize = Number.parseInt(String(query.pageSize ?? ''), 10);

  const pageNum = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : DEFAULT_PAGE_NUM;
  const clampedSize =
    Number.isFinite(rawSize) && rawSize > 0 ? Math.min(rawSize, maxSize) : defaultSize;

  return {
    pageNum,
    pageSize: clampedSize,
    limit: clampedSize,
    offset: (pageNum - 1) * clampedSize
  };
}

/**
 * 安全解析游标分页单次拉取条数（强制上限 100）
 *
 * @param rawLimit 客户端传入的 limit
 * @param defaultLimit 未传或非法时的默认条数
 * @param maxLimit 最大允许条数
 * @returns 裁剪后的安全 limit
 */
export function parseCursorLimit(
  rawLimit: number | string | undefined,
  defaultLimit = 20,
  maxLimit = MAX_PAGE_SIZE
): number {
  const parsed = Number.parseInt(String(rawLimit ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(parsed, maxLimit);
}

/**
 * 基于数据库返回的最多 `limit + 1` 条记录构造标准游标分页结果
 *
 * @param rows 数据库查询结果（按排序键查询了 `limit + 1` 条）
 * @param limit 客户端实际请求条数
 * @param buildCursor 从本页最后一条记录提取下一页游标的纯函数
 * @returns 包含裁剪后 `list`、`hasMore` 与 `nextCursor` 的标准结构
 */
export function buildCursorResult<T>(
  rows: T[],
  limit: number,
  buildCursor: (lastItem: T) => { lastId: EntityId; lastSortValue?: unknown }
): CursorPaginatedResult<T> {
  const hasMore = rows.length > limit;
  const list = hasMore ? rows.slice(0, limit) : rows;
  const lastRecord = list.length > 0 ? list[list.length - 1] : undefined;

  return {
    list,
    nextCursor: lastRecord ? buildCursor(lastRecord) : null,
    hasMore
  };
}

/**
 * 转义 PostgreSQL `LIKE` / `ILIKE` 模式中的元字符（`\`、`%`、`_`），防止通配符逃逸与词尾反斜杠吞噬闭合 `%`
 */
export function escapeLikePattern(raw: string): string {
  return String(raw || '').replace(/[\\%_]/g, '\\$&');
}

/**
 * 构造安全的 PostgreSQL `%keyword%` 子串包含匹配模式（已自动转义 `%`、`_`、`\`）
 */
export function buildContainsLikePattern(keyword: string): string {
  return `%${escapeLikePattern(keyword.trim())}%`;
}
