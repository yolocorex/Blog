import type { EntityId, RouteItem } from '@/types/app/common';
import type { FriendRelationStatus } from '../friend/types';

export interface UserProfile {
  userId: EntityId | null; // 用户雪花 ID
  avatar: string; // 用户头像
  username: string; // 用户名
  roleId?: EntityId; // RBAC 角色雪花 ID
  roleCode?: string; // RBAC 角色编码
  roleName?: string; // RBAC 角色名称
  role: number; // 角色等级（派生自 roles.level）
  permissions?: string[]; // 授权权限编码集合
  email: string; // 用户邮箱
  bio?: string; // 个人简介
  githubUrl?: string; // GitHub 主页地址
  giteeUrl?: string; // Gitee 主页地址
  banned: boolean; // 用户是否被禁言
  bannedUntil?: string | null; // 禁言到期时间（null 表示永久禁言）
  banReason?: string | null; // 禁言原因
  isLocked?: boolean; // 是否锁定禁止登录
  lockType?: 'auto' | 'manual' | null; // 锁定类型（自动暴破锁 / 管理员手动锁）
  lockedUntil?: string | null; // 锁定到期时间（null 表示永久锁定）
  lockReason?: string | null; // 锁定原因
  failedLoginAttempts?: number; // 连续登录失败次数
  articleCount?: number; // 已发布文章数
  totalViews?: number; // 累计阅读数
  followerCount?: number; // 粉丝数
  followingCount?: number; // 关注数
  createdAt: string; // 用户注册时间
  lastLoginAt?: string | null; // 最近登录时间
  deletedAt: string | null; // 用户注销时间
}

export interface AuthPublicKeyResponse {
  keyId: string;
  publicKey: string;
  algorithm: string;
}

export interface RegisterAction {
  Request: {
    username: string;
    email: string;
    code: string;
    password: string;
  };
  Response: UserProfile & { accessToken?: string };
}

export interface ResetPassword {
  Request: {
    email: string;
    code: string;
    password: string;
  };
}

export interface SiteConfig {
  themeAccent: 'pine' | 'amber' | 'iris' | 'ocean';
  articleReviewEnabled?: boolean;
}

export interface UserPublicCard {
  id: EntityId;
  username: string;
  avatar: string;
  bio: string;
  githubUrl: string;
  giteeUrl: string;
  roleName: string;
  roleCode: string;
  articleCount: number;
  totalViews: number;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isSelf: boolean;
  friendRelation?: FriendRelationStatus;
  pendingRequestId?: EntityId | null;
  createdAt: string;
}

export interface FollowActionResponse {
  followingId: EntityId;
  isFollowing: boolean;
  followerCount: number;
}

export interface FollowUserItem {
  id: EntityId;
  username: string;
  avatar: string;
  bio: string;
  githubUrl: string;
  giteeUrl: string;
  articleCount: number;
  followerCount: number;
  isFollowing: boolean;
  isMutual: boolean;
  followedAt: string;
}

export interface FollowListQuery {
  type?: 'following' | 'followers';
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
}

export interface FollowListResult {
  list: FollowUserItem[];
  total: number;
  followingTotal: number;
  followersTotal: number;
  pageNum: number;
  pageSize: number;
}

export interface AppInitResponse {
  siteConfig?: SiteConfig;
  user: UserProfile | null;
  routes: RouteItem[];
}

export interface SendEmailCode {
  Request: {
    email: string;
    type: 'register' | 'reset' | 'update';
  };
}

export interface LoginAction {
  Request: {
    username?: string;
    email?: string;
    password: string;
  };
  Response: UserProfile & { accessToken?: string };
}

export interface UpdateMyProfile {
  Request: {
    username?: string;
    bio?: string;
    githubUrl?: string;
    giteeUrl?: string;
  };
  Response: { accessToken?: string } | null;
}

export interface AdminUpdateUser {
  Request: {
    username?: string;
    roleId?: EntityId;
    banned?: boolean;
    bannedUntil?: string | null;
    banReason?: string | null;
    bio?: string;
    githubUrl?: string;
    giteeUrl?: string;
  };
}

export interface GetUsers {
  Request: {
    pageNum: number;
    pageSize: number;
    username?: string;
    registerDate?: string;
    roleId?: EntityId;
    banned?: boolean;
    isDeleted?: number;
    lockStatus?: 'all' | 'locked' | 'normal';
  };
  Response: {
    list: (UserProfile & { id: EntityId })[];
    total: number;
    pageNum?: number;
    pageSize?: number;
  };
}

export interface UpdateAvatar {
  Request: FormData;
  Response: { avatar?: string; accessToken?: string } | null;
}

export interface UpdatePassword {
  Request: {
    oldPassword: string;
    newPassword: string;
  };
}

export interface LockUserAction {
  Request: {
    lockedUntil?: string | null;
    lockReason?: string | null;
  };
}

export interface UpdateEmail {
  Request: {
    password: string;
    email: string;
    code: string;
  };
}
