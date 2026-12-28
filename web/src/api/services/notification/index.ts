/*
 * @Description: 站内消息通知 API 服务与类型定义
 */
import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';

export interface UnreadSummary {
  totalUnread: number;
  interactionUnread: number;
  dmUnread: number;
  systemUnread: number;
  announcementUnread?: number;
  byType: {
    comment: number;
    reply: number;
    favorite: number;
    like: number;
    dm: number;
    system: number;
    follow?: number;
    friendRequest?: number;
    friendAccepted?: number;
  };
}

export interface NotificationItem {
  id: EntityId;
  type: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  title: string;
  content: string;
  targetType: 1 | 2 | 3 | 4 | 5;
  targetId: EntityId;
  articleId: EntityId | null;
  commentId: EntityId | null;
  extra: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  sender: { id: EntityId; username: string; avatar: string } | null;
  article: { id: EntityId; title: string } | null;
}

export interface NotificationListResult {
  list: NotificationItem[];
  total: number;
  pageNum: number;
  pageSize: number;
}

export const getNotifications = (params?: {
  pageNum?: number;
  pageSize?: number;
  category?: 'all' | 'interaction' | 'comment' | 'like' | 'favorite' | 'dm' | 'system';
  isRead?: 0 | 1;
}) => http.get<NotificationListResult>({ url: '/notifications', params });

export const getUnreadSummary = () =>
  http.get<UnreadSummary>({ url: '/notifications/unread-summary' });

export const markNotificationRead = (id: EntityId) =>
  http.patch<UnreadSummary>({ url: `/notifications/${id}/read` });

export const markAllNotificationsRead = (
  category: 'all' | 'interaction' | 'comment' | 'like' | 'favorite' | 'system' = 'all'
) => http.patch<UnreadSummary>({ url: '/notifications/read-all', params: { category } });

export const deleteNotification = (id: EntityId) =>
  http.delete<{ deleted: boolean; summary: UnreadSummary }>({ url: `/notifications/${id}` });
