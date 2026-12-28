/**
 * @fileoverview 后台仪表盘统计纯函数计算与角色视角边界解析器（Dashboard Metrics）
 * @description
 *   将时间序列生成、环比增长率、六维创作者雷达分值归一化及 RBAC 视角隔离规则抽离为无副作用纯函数，
 *   既消除单文件膨胀，又支持零数据库依赖的高速单元测试。
 */

export interface DashboardOperatorInfo {
  readonly role?: number | null;
  readonly roleCode?: string | null;
}

export interface DashboardQueryInput {
  readonly range?: string;
  readonly view?: string;
  readonly refresh?: boolean | string | number;
}

export interface ResolvedDashboardOptions {
  readonly isSuperAdmin: boolean;
  readonly scope: 'all' | 'self';
  readonly range: '7d' | '30d';
  readonly rangeDays: number;
  readonly forceRefresh: boolean;
}

export interface PeriodDeltaResult {
  readonly current: number;
  readonly previous: number;
  readonly growthPct: number;
}

/**
 * 纯函数：生成最近 `days` 天的本地 `YYYY-MM-DD` 日期序列（升序，末尾包含今天）
 *
 * @param days 天数（默认 7）
 * @returns 日期字符串数组
 */
export function buildRecentDates(days = 7): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${day}`);
  }
  return result;
}

/**
 * 纯函数：计算双周期环比变化率（保留 1 位小数，上期为 0 时正增长计 100%）
 */
export function calcDelta(current: number, previous: number): PeriodDeltaResult {
  const cur = Number(current || 0);
  const prev = Number(previous || 0);
  if (prev === 0) {
    return { current: cur, previous: prev, growthPct: cur > 0 ? 100 : 0 };
  }
  const pct = Number((((cur - prev) / prev) * 100).toFixed(1));
  return { current: cur, previous: prev, growthPct: pct };
}

/**
 * 纯函数：将原始创作指标按目标基准值归一化至 `[0, 100]` 区间（供创作者六维雷达图渲染）
 */
export function normalizeScore(value: number, target: number): number {
  if (!target || target <= 0) return 0;
  const raw = Math.round((Number(value || 0) / target) * 100);
  return Math.max(0, Math.min(100, raw));
}

/**
 * 纯函数：规范化仪表盘筛选参数并强制执行 RBAC 数据隔离边界
 *
 * @description
 *   安全不变量：普通管理员（`role = 2`）即使在 Query 显式伪造 `view=all`，也会被强制锁定为 `'self'` 个人创作视角。
 */
export function resolveDashboardOptions(
  operator: DashboardOperatorInfo = {},
  options: DashboardQueryInput = {}
): ResolvedDashboardOptions {
  const isSuperAdmin = operator.roleCode === 'super_admin' || Number(operator.role) === 1;
  const requestedView = options.view === 'self' ? 'self' : 'all';
  const scope = isSuperAdmin ? requestedView : 'self';
  const range = options.range === '30d' ? '30d' : '7d';
  const rangeDays = range === '30d' ? 30 : 7;
  const forceRefresh =
    options.refresh === true || options.refresh === 'true' || options.refresh === '1';

  return { isSuperAdmin, scope, range, rangeDays, forceRefresh };
}
