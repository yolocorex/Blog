/*
 * @Description: RBAC 角色权限服务与类型定义
 */

import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';

export interface RoleItem {
  id: EntityId;
  code: string;
  name: string;
  level: number;
  dataScope: 'ALL' | 'SELF';
  description: string;
  isBuiltin: boolean;
  isEnabled: boolean;
  sortOrder: number;
  routeCount?: number;
  userCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleOption {
  id: EntityId;
  code: string;
  name: string;
  level: number;
  dataScope: 'ALL' | 'SELF';
  isBuiltin: boolean;
}

export interface RolePayload {
  code?: string;
  name: string;
  level: number;
  dataScope: 'ALL' | 'SELF';
  description?: string;
  isEnabled?: boolean;
  sortOrder?: number;
}

export const getRoles = (params?: { keyword?: string; isEnabled?: boolean }) =>
  http.get<RoleItem[]>({ url: '/admin/roles', params });

export const getRoleOptions = () => http.get<RoleOption[]>({ url: '/admin/roles/options' });

export const createRole = (params: RolePayload) =>
  http.post<RoleItem>({ url: '/admin/roles', params });

export const updateRole = (id: EntityId, params: Partial<RolePayload>) =>
  http.put<RoleItem>({ url: `/admin/roles/${id}`, params });

export const deleteRole = (id: EntityId) => http.delete<null>({ url: `/admin/roles/${id}` });

export const getRoleRoutes = (id: EntityId) =>
  http.get<{ roleId: EntityId; routeIds: EntityId[] }>({ url: `/admin/roles/${id}/routes` });

export const updateRoleRoutes = (id: EntityId, routeIds: EntityId[]) =>
  http.put<{ roleId: EntityId; routeIds: EntityId[] }>({
    url: `/admin/roles/${id}/routes`,
    params: { routeIds }
  });
