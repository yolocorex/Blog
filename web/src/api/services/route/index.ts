/*
 * @Description: 菜单路由管理服务与类型定义
 */

import { http } from '@/api/http';
import type { EntityId, RouteItem } from '@/types/app/common';

export interface RoutePayload {
  path: string;
  name: string;
  component: string;
  permissionCode?: string | null;
  parentId?: EntityId | null;
  nodeType?: 'directory' | 'menu' | 'page' | 'button';
  sortOrder?: number;
  isEnabled?: boolean;
  meta: {
    title: string;
    icon?: string;
    type: 'category' | 'header' | 'normal' | 'admin';
  };
}

export const getAdminRoutes = (params?: {
  keyword?: string;
  type?: string;
  isEnabled?: boolean;
  asTree?: boolean;
}) => http.get<RouteItem[]>({ url: '/admin/routes', params });

export const createRoute = (params: RoutePayload) =>
  http.post<RouteItem>({ url: '/admin/routes', params });

export const updateRoute = (id: EntityId, params: Partial<RoutePayload>) =>
  http.put<null>({ url: `/admin/routes/${id}`, params });

export const toggleRouteStatus = (id: EntityId, isEnabled: boolean) =>
  http.patch<null>({ url: `/admin/routes/${id}/status`, params: { isEnabled } });

export const deleteRoute = (id: EntityId) => http.delete<null>({ url: `/admin/routes/${id}` });
