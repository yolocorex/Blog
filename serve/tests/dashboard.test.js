/*
 * @Description: 后台管理看板服务单元测试（角色权限边界、时间窗口解析、环比计算与归一化评分）
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const dashboardService = require('../src/service/dashboard.service');

test('resolveDashboardOptions: 普通管理员即使传 view=all 也必须强制锁定 scope=self', () => {
  const opts = dashboardService.resolveDashboardOptions(
    { role: 2, roleCode: 'admin' },
    { range: '30d', view: 'all', refresh: true }
  );
  assert.equal(opts.isSuperAdmin, false);
  assert.equal(opts.scope, 'self');
  assert.equal(opts.range, '30d');
  assert.equal(opts.rangeDays, 30);
  assert.equal(opts.forceRefresh, true);
});

test('resolveDashboardOptions: 超级管理员支持在 all 与 self 视图间自由切换', () => {
  const defaultOpts = dashboardService.resolveDashboardOptions(
    { role: 1, roleCode: 'super_admin' },
    {}
  );
  assert.equal(defaultOpts.isSuperAdmin, true);
  assert.equal(defaultOpts.scope, 'all');
  assert.equal(defaultOpts.range, '7d');
  assert.equal(defaultOpts.rangeDays, 7);

  const selfOpts = dashboardService.resolveDashboardOptions(
    { role: 1, roleCode: 'super_admin' },
    { view: 'self', range: '30d' }
  );
  assert.equal(selfOpts.scope, 'self');
  assert.equal(selfOpts.range, '30d');
  assert.equal(selfOpts.rangeDays, 30);
});

test('calcDelta: 正确计算正向增长、负向下降与零基准边界', () => {
  assert.deepEqual(dashboardService.calcDelta(15, 10), {
    current: 15,
    previous: 10,
    growthPct: 50
  });
  assert.deepEqual(dashboardService.calcDelta(8, 10), {
    current: 8,
    previous: 10,
    growthPct: -20
  });
  assert.deepEqual(dashboardService.calcDelta(5, 0), {
    current: 5,
    previous: 0,
    growthPct: 100
  });
  assert.deepEqual(dashboardService.calcDelta(0, 0), {
    current: 0,
    previous: 0,
    growthPct: 0
  });
});

test('normalizeScore & buildRecentDates: 边界值裁剪与 84 天热力序列长度准确', () => {
  assert.equal(dashboardService.normalizeScore(0, 100), 0);
  assert.equal(dashboardService.normalizeScore(50, 100), 50);
  assert.equal(dashboardService.normalizeScore(260, 100), 100);
  assert.equal(dashboardService.normalizeScore(10, 0), 0);

  const dates84 = dashboardService.buildRecentDates(84);
  assert.equal(dates84.length, 84);
  assert.match(dates84[0], /^\d{4}-\d{2}-\d{2}$/);
  assert.match(dates84[83], /^\d{4}-\d{2}-\d{2}$/);
});
