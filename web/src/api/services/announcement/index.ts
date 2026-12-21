/*
 * @Description: 系统公告前后台 API 服务与类型定义（支持定时生效 startsAt、已读人数 readCount 与全部已读）
 */
import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';
import type { UnreadSummary } from '../notification';

export type AnnouncementLevel = 'info' | 'warning' | 'important';
export type AnnouncementDisplayMode = 'banner' | 'modal' | 'both';

export interface AnnouncementItem {
  id: EntityId;
  title: string;
  summary: string;
  content: string;
  level: AnnouncementLevel;
  displayMode: AnnouncementDisplayMode;
  isPinned: boolean;
  status: 0 | 1 | 2;
  publishedAt: string | null;
  startsAt?: string | null;
  expiresAt: string | null;
  isScheduled?: boolean;
  isExpired?: boolean;
  readCount?: number;
  publisherId: EntityId | null;
  publisherName: string;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveAnnouncementsResult {
  banners: AnnouncementItem[];
  modals: AnnouncementItem[];
}

export interface AnnouncementListResult {
  list: AnnouncementItem[];
  total: number;
  pageNum: number;
  pageSize: number;
}

export interface AnnouncementPayload {
  title: string;
  summary?: string;
  content: string;
  level?: AnnouncementLevel;
  displayMode?: AnnouncementDisplayMode;
  isPinned?: boolean;
  status?: 0 | 1 | 2;
  startsAt?: string | null;
  expiresAt?: string | null;
}

export const getActiveAnnouncements = () =>
  http.get<ActiveAnnouncementsResult>({
    url: '/announcements/active',
    config: { ignoreLoading: true }
  });

export const getPublicAnnouncements = (params?: {
  pageNum?: number;
  pageSize?: number;
  level?: AnnouncementLevel | '';
}) => http.get<AnnouncementListResult>({ url: '/announcements', params });

export const markAnnouncementRead = (id: EntityId) =>
  http.post<{ announcementId: EntityId; isRead: boolean; summary?: UnreadSummary }>({
    url: `/announcements/${id}/read`,
    config: { ignoreLoading: true }
  });

export const markAllAnnouncementsRead = () =>
  http.post<{ summary?: UnreadSummary }>({ url: '/announcements/read-all' });

/** 当前用户单边从本人站内信删除（隐藏）指定系统公告 */
export const dismissAnnouncement = (id: EntityId) =>
  http.delete<{ announcementId: EntityId; dismissed: boolean; summary?: UnreadSummary }>({
    url: `/announcements/${id}/dismiss`
  });

export const getAdminAnnouncements = (params?: {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  level?: string;
  status?: number | string;
}) => http.get<AnnouncementListResult>({ url: '/admin/announcements', params });

export const createAnnouncement = (params: AnnouncementPayload) =>
  http.post<AnnouncementItem>({ url: '/admin/announcements', params });

export const updateAnnouncement = (id: EntityId, params: Partial<AnnouncementPayload>) =>
  http.put<AnnouncementItem>({ url: `/admin/announcements/${id}`, params });

export const updateAnnouncementStatus = (id: EntityId, status: 0 | 1 | 2) =>
  http.patch<AnnouncementItem>({ url: `/admin/announcements/${id}/status`, params: { status } });

export const deleteAnnouncement = (id: EntityId) =>
  http.delete<{ id: EntityId }>({ url: `/admin/announcements/${id}` });
