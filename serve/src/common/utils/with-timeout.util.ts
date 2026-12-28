/**
 * @fileoverview 异步操作硬超时保护与数值安全转换工具
 */

/**
 * 为任意 Promise 附加硬超时熔断保护（用于 `/ready` 探针与外部依赖调用，防半开 TCP 连接挂死协程）
 *
 * @param task 待执行的异步任务
 * @param timeoutMs 最大等待毫秒数
 * @returns 原任务结果；超时则立即以 Error 拒绝并自动回收定时器句柄
 */
export function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`health check timeout after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([task, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * 将 PostgreSQL `COUNT(*)` / `SUM()` 返回的字符串或可空值安全转换为非负 JS 整数
 *
 * @description
 *   `node-postgres` 默认将 PG `BIGINT` 聚合结果（如 `COUNT(*)`）返回为 `string`。
 *   对于计数、浏览量汇总等远低于 `2^53 - 1` 的统计指标，统一通过本函数归一化为前端期望的 `number`。
 *
 * @param value 数据库聚合字段值
 * @param fallback 非法或空值时的回退默认值
 * @returns 安全整数值
 */
export function toSafeInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.trunc(value) : fallback;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
  }
  return fallback;
}
