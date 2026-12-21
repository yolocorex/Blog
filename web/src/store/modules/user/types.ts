import type { EntityId } from '@/types/app/common';

export interface UserState {
  userId: EntityId | null; // 用户雪花 ID
  avatar: string; // 用户头像
  username: string; // 用户名
  roleId?: EntityId; // RBAC 角色雪花 ID
  roleCode?: string; // RBAC 角色编码（如 super_admin / admin / user）
  roleName?: string; // RBAC 角色中文名
  role: number; // 角色权限等级（派生自 roles.level：1 超管 / 2 普管 / 3 普通用户 / 4 游客）
  permissions?: string[]; // 当前角色拥有的权限编码集合
  email: string; // 用户邮箱
  bio?: string; // 个人简介
  githubUrl?: string; // GitHub 主页地址
  giteeUrl?: string; // Gitee 主页地址
  banned: boolean; // 用户是否被禁言
  bannedUntil?: string | null; // 禁言到期时间
  banReason?: string | null; // 禁言原因
  articleCount?: number; // 发布文章数
  totalViews?: number; // 累计阅读数
  followerCount?: number; // 粉丝数
  followingCount?: number; // 关注数
  createdAt: string; // 用户注册时间
  lastLoginAt?: string | null; // 最近登录时间
  phase: 'initializing' | 'guest' | 'authenticated'; // 标识当前身份阶段和驱动初始化逻辑
}
