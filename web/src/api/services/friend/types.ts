/*
 * @Description: 好友模块强类型契约定义（全链路 EntityId = string）
 */
import type { EntityId } from '@/types/app/common';

export type FriendRelationStatus = 'self' | 'friend' | 'pending_sent' | 'pending_received' | 'none';

export interface FriendPeerBrief {
  id: EntityId;
  username: string;
  avatar: string;
  bio: string;
}

export interface FriendItem {
  friendshipId: EntityId;
  userId: EntityId;
  username: string;
  avatar: string;
  bio: string;
  remark: string;
  becameFriendAt: string;
}

export interface FriendListResult {
  list: FriendItem[];
  total: number;
  pendingReceivedCount: number;
  pageNum: number;
  pageSize: number;
}

export interface FriendRequestItem {
  id: EntityId;
  fromUserId: EntityId;
  toUserId: EntityId;
  message: string;
  /** 0 待处理 / 1 已同意 / 2 已拒绝 / 3 已撤回 */
  status: number;
  handledAt: string | null;
  createdAt: string;
  peerUser: FriendPeerBrief | null;
}

export interface FriendRequestListResult {
  box: 'received' | 'sent';
  list: FriendRequestItem[];
  total: number;
  pendingReceivedCount: number;
  pageNum: number;
  pageSize: number;
}

export interface SearchFriendUserItem extends FriendPeerBrief {
  relationStatus: FriendRelationStatus;
  pendingRequestId: EntityId | null;
}

export interface FriendRelationResult {
  userId: EntityId;
  status: FriendRelationStatus;
  pendingRequestId: EntityId | null;
}
