/*
 * @Description: 一对一用户私聊 API 服务与类型定义（支持用户搜索、雪花游标分页与已读回执）
 */
import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';
import type { UnreadSummary } from '../notification';

export interface DmPeerUser {
  id: EntityId;
  username: string;
  avatar: string;
  bio?: string;
}

export interface DmConversationItem {
  id: EntityId;
  peerUser: DmPeerUser;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface DmMessageItem {
  id: EntityId;
  conversationId: EntityId;
  senderId: EntityId;
  receiverId: EntityId;
  content: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  sender: DmPeerUser | null;
  /** 前端乐观发送态（仅本地渲染用） */
  localStatus?: 'sending' | 'failed';
}

export interface DmMessagesResult {
  list: DmMessageItem[];
  total: number | null;
  hasMore?: boolean;
  nextBeforeId?: EntityId | null;
  pageNum: number;
  pageSize: number;
}

export const searchDmUsers = (keyword: string, limit = 10) =>
  http.get<DmPeerUser[]>({
    url: '/dm/users/search',
    params: { keyword, limit },
    config: { ignoreLoading: true }
  });

export const getDmConversations = () =>
  http.get<DmConversationItem[]>({ url: '/dm/conversations' });

export const createOrGetDmConversation = (peerUserId: EntityId) =>
  http.post<DmConversationItem>({ url: '/dm/conversations', params: { peerUserId } });

export const getDmMessages = (
  conversationId: EntityId,
  params?: { pageNum?: number; pageSize?: number; beforeId?: EntityId }
) => http.get<DmMessagesResult>({ url: `/dm/conversations/${conversationId}/messages`, params });

export const sendDmMessage = (conversationId: EntityId, content: string) =>
  http.post<DmMessageItem>({
    url: `/dm/conversations/${conversationId}/messages`,
    params: { content },
    config: { ignoreLoading: true }
  });

/** 单边删除当前用户的私聊会话（不影响对方记录） */
export const deleteDmConversation = (conversationId: EntityId) =>
  http.delete<{ conversationId: EntityId; summary?: UnreadSummary }>({
    url: `/dm/conversations/${conversationId}`
  });

/** 单边删除当前用户的单条私聊消息（不影响对方记录） */
export const deleteDmMessage = (messageId: EntityId) =>
  http.delete<{ messageId: EntityId; summary?: UnreadSummary }>({
    url: `/dm/messages/${messageId}`
  });
