/*
 * @Description: 后台操作审计日志前端单测（日期格式桥接、动态路由挂载与 API 契约校验）
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { http } from '@/api/http';
import api from '@/api';
import { transformRoutes } from '@/router';
import { formatYmdToIsoDate } from '@/pages/admin/OperationLogs/constants';
import type { RouteItem } from '@/types/app/common';

describe('Admin OperationLogs Module', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converts DynamicForm YYYYMMDD rangePicker dates to backend ISO YYYY-MM-DD', () => {
    expect(formatYmdToIsoDate('20261219')).toBe('2026-12-19');
    expect(formatYmdToIsoDate('2026-12-19')).toBe('2026-12-19');
    expect(formatYmdToIsoDate('')).toBeUndefined();
    expect(formatYmdToIsoDate(undefined)).toBeUndefined();
    expect(formatYmdToIsoDate('invalid')).toBeUndefined();
  });

  it('mounts OperationLogs under /admin when returned by backend /app/init', () => {
    const routes: RouteItem[] = [
      {
        id: '18',
        path: 'operation-logs',
        name: 'operationLogs',
        component: 'OperationLogs',
        meta: {
          icon: 'AuditOutlined',
          type: 'admin',
          title: '操作日志'
        }
      }
    ];

    const routeTree = transformRoutes(routes);
    const adminRoute = routeTree.find((item) => item.path === '/admin');
    expect(adminRoute).toBeDefined();
    const auditChild = adminRoute?.children?.find((child) => child.path === 'operation-logs');
    expect(auditChild).toBeDefined();
  });

  it('sends exact RESTful /admin/operation-logs requests with body enabled for DELETE prune', async () => {
    const getSpy = vi.spyOn(http, 'get').mockResolvedValue({
      code: '200',
      message: 'ok',
      data: { list: [], total: 0, pageNum: 1, pageSize: 20 }
    });
    const deleteSpy = vi.spyOn(http, 'delete').mockResolvedValue({
      code: '200',
      message: 'ok',
      data: { deletedCount: 12, beforeDays: 90 }
    });

    await api.operationLogApi.getOperationLogs({ pageNum: 1, pageSize: 20, module: 'auth' });
    expect(getSpy).toHaveBeenCalledWith({
      url: '/admin/operation-logs',
      params: { pageNum: 1, pageSize: 20, module: 'auth' }
    });

    await api.operationLogApi.getOperationLogById('260053436530167808');
    expect(getSpy).toHaveBeenCalledWith({
      url: '/admin/operation-logs/260053436530167808'
    });

    await api.operationLogApi.pruneOperationLogs({ beforeDays: 90 });
    expect(deleteSpy).toHaveBeenCalledWith({
      url: '/admin/operation-logs/prune',
      params: { beforeDays: 90 },
      config: { ignoreLoading: false },
      customizeOpt: { useBodyForDelete: true }
    });
  });
});
