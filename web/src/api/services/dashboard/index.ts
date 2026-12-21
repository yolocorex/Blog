import { http } from '@/api/http';
import type { DashboardQueryParams, GetDashboardStats } from './types';

/** 获取后台仪表盘统计数据（支持 7d/30d 时间范围、超管视角切换与强制刷新） */
export const getDashboardStats = (params?: DashboardQueryParams) =>
  http.get<GetDashboardStats['Response']>({
    url: '/admin/dashboard/stats',
    params: params
      ? {
          range: params.range,
          view: params.view,
          ...(params.refresh ? { refresh: '1' } : {})
        }
      : undefined
  });
