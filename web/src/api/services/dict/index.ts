/*
 * @Description: 数据字典服务与类型定义
 */

import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';

export interface DictTypeItem {
  id: EntityId;
  code: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  isEnabled: boolean;
  sortOrder: number;
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DictOptionItem {
  id: EntityId;
  dictTypeId?: EntityId;
  label: string;
  value: string;
  color: string;
  isDefault: boolean;
  isBuiltin?: boolean;
  isEnabled?: boolean;
  sortOrder: number;
  remark?: string;
}

export const getPublicDict = (code: string) =>
  http.get<DictOptionItem[]>({ url: `/dicts/${code}` });

export const getPublicDictBatch = (codes: string[]) =>
  http.get<Record<string, DictOptionItem[]>>({
    url: '/dicts',
    params: { codes: codes.join(',') }
  });

export const getDictTypes = (params?: { keyword?: string; isEnabled?: boolean }) =>
  http.get<DictTypeItem[]>({ url: '/admin/dict-types', params });

export const createDictType = (params: {
  code: string;
  name: string;
  description?: string;
  isEnabled?: boolean;
  sortOrder?: number;
}) => http.post<DictTypeItem>({ url: '/admin/dict-types', params });

export const updateDictType = (
  id: EntityId,
  params: Partial<{
    code: string;
    name: string;
    description: string;
    isEnabled: boolean;
    sortOrder: number;
  }>
) => http.put<DictTypeItem>({ url: `/admin/dict-types/${id}`, params });

export const deleteDictType = (id: EntityId) =>
  http.delete<null>({ url: `/admin/dict-types/${id}` });

export const getDictItems = (params?: {
  dictTypeId?: EntityId;
  keyword?: string;
  isEnabled?: boolean;
}) => http.get<DictOptionItem[]>({ url: '/admin/dict-items', params });

export const createDictItem = (params: {
  dictTypeId: EntityId;
  label: string;
  value: string;
  color?: string;
  isDefault?: boolean;
  isEnabled?: boolean;
  sortOrder?: number;
  remark?: string;
}) => http.post<DictOptionItem>({ url: '/admin/dict-items', params });

export const updateDictItem = (
  id: EntityId,
  params: Partial<{
    label: string;
    value: string;
    color: string;
    isDefault: boolean;
    isEnabled: boolean;
    sortOrder: number;
    remark: string;
  }>
) => http.put<DictOptionItem>({ url: `/admin/dict-items/${id}`, params });

export const deleteDictItem = (id: EntityId) =>
  http.delete<null>({ url: `/admin/dict-items/${id}` });
