/*
 * @Description: 分页参数安全解析与 limit+1 游标分页结果构造工具（防超大 pageSize 打爆数据库）
 */

const DEFAULT_PAGE_NUM = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

/**
 * 规范化分页参数，强制约束页码 >= 1 且单页条数不超过安全上限（默认 100）
 *
 * @param {object} [query={}] 查询参数对象
 * @param {number|string} [query.pageNum=1] 页码
 * @param {number|string} [query.pageSize=10] 每页条数
 * @param {object} [options={}] 覆盖默认配置
 * @param {number} [options.defaultSize=10] 默认条数
 * @param {number} [options.maxSize=100] 允许最大条数
 * @returns {{ pageNum: number, pageSize: number, limit: number, offset: number }} 安全分页参数
 */
function parsePagination(query = {}, options = {}) {
  const { defaultSize = DEFAULT_PAGE_SIZE, maxSize = MAX_PAGE_SIZE } = options;
  const rawPage = Number.parseInt(query.pageNum, 10);
  const rawSize = Number.parseInt(query.pageSize, 10);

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
 * 规范化游标滚动加载单次条数（强制上限 100），配合 SQL 查询 limit + 1 精准判定 hasMore
 *
 * @param {number|string} rawLimit 请求传入的 limit
 * @param {number} [defaultLimit=20] 默认条数
 * @param {number} [maxLimit=100] 安全上限
 * @returns {number} 合法单次条数
 */
function parseCursorLimit(rawLimit, defaultLimit = 20, maxLimit = MAX_PAGE_SIZE) {
  const parsed = Number.parseInt(rawLimit, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(parsed, maxLimit);
}

/**
 * 根据查出的 limit + 1 条记录构造精准游标响应（避免剩余条数恰好等于 limit 时多发一次空请求）
 *
 * @template T
 * @param {T[]} rows 数据库查询返回的记录数组（最多 limit + 1 条）
 * @param {number} limit 业务请求的每页条数
 * @param {(lastItem: T) => { lastId: string, lastSortValue: unknown }} buildCursor 提取下一游标的函数
 * @returns {{ list: T[], nextCursor: { lastId: string, lastSortValue: unknown } | null, hasMore: boolean }} 游标分页结构
 */
function buildCursorResult(rows, limit, buildCursor) {
  const hasMore = rows.length > limit;
  const list = hasMore ? rows.slice(0, limit) : rows;
  const lastRecord = list.length > 0 ? list[list.length - 1] : null;

  return {
    list,
    nextCursor: lastRecord ? buildCursor(lastRecord) : null,
    hasMore
  };
}

module.exports = {
  MAX_PAGE_SIZE,
  parsePagination,
  parseCursorLimit,
  buildCursorResult
};
