/*
 * @Description: 好友社交领域 API 服务（与开放私聊 /api/v1/dm/* 独立并存，支持对非好友直接私信）
 */
import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';
import type {
  FriendListResult,
  FriendRelationResult,
  FriendRequestListResult,
  SearchFriendUserItem
} from './types';

export * from './types';

/** 分页获取我的好友列表（支持按备注名或用户名检索） */
export const getFriends = (params?: { pageNum?: number; pageSize?: number; keyword?: string }) =>
  http.get<FriendListResult>({ url: '/friends', params });

/** 搜索站内可添加用户并批量附带好友关系态 */
export const searchFriendUsers = (keyword: string, limit = 12) =>
  http.get<SearchFriendUserItem[]>({
    url: '/friends/users/search',
    params: { keyword, limit },
    config: { ignoreLoading: true }
  });

/** 查询与指定用户的好友关系状态 */
export const getFriendRelation = (userId: EntityId) =>
  http.get<FriendRelationResult>({
    url: `/friends/relations/${userId}`,
    config: { ignoreLoading: true }
  });

/** 分页获取好友申请列表（收到的 / 发出的） */
export const getFriendRequests = (params?: {
  box?: 'received' | 'sent';
  status?: number;
  pageNum?: number;
  pageSize?: number;
}) => http.get<FriendRequestListResult>({ url: '/friends/requests', params });

/** 发起好友申请（若对方已有 pending 申请，后端自动撮合建立好友关系） */
export const sendFriendRequest = (targetUserId: EntityId, message = '') =>
  http.post<{ id: EntityId; status: number; autoAccepted: boolean }>({
    url: '/friends/requests',
    params: { targetUserId, message }
  });

/** 同意收到的好友申请 */
export const acceptFriendRequest = (requestId: EntityId) =>
  http.post<{ requestId: EntityId; friendUserId: EntityId; status: number }>({
    url: `/friends/requests/${requestId}/accept`
  });

/** 拒绝收到的好友申请 */
export const rejectFriendRequest = (requestId: EntityId) =>
  http.post<{ requestId: EntityId; status: number }>({
    url: `/friends/requests/${requestId}/reject`
  });

/** 撤回自己发出的待处理好友申请 */
export const cancelFriendRequest = (requestId: EntityId) =>
  http.delete<{ requestId: EntityId; status: number }>({
    url: `/friends/requests/${requestId}`
  });

/** 修改好友备注名 */
export const updateFriendRemark = (friendUserId: EntityId, remark: string) =>
  http.patch<{ friendUserId: EntityId; remark: string }>({
    url: `/friends/${friendUserId}/remark`,
    params: { remark }
  });

/** 解除好友关系（既有私聊历史完整保留） */
export const removeFriend = (friendUserId: EntityId) =>
  http.delete<{ friendUserId: EntityId; removed: boolean }>({
    url: `/friends/${friendUserId}`
  });
