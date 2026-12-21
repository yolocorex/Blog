/*
 * @Description: 文章评论与后台评论管理 API 类型定义
 */
import type { EntityId } from '@/types/app/common';

export interface CommentUserBrief {
  id: EntityId;
  username: string;
  avatar: string;
}

export interface CommentItem {
  id: EntityId;
  articleId: EntityId;
  userId: EntityId | null;
  level: 1 | 2;
  rootCommentId: EntityId | null;
  parentId: EntityId | null;
  replyToUserId: EntityId | null;
  content: string;
  images?: string[];
  isTop: boolean;
  likeCount: number;
  replyCount: number;
  status: number;
  likedByMe: boolean;
  isArticleAuthor: boolean;
  createdAt: string;
  user: CommentUserBrief | null;
  replyToUser: CommentUserBrief | null;
  repliesPreview?: CommentItem[];
}

export interface ArticleCommentsResult {
  list: CommentItem[];
  total: number;
  articleCommentCount: number;
  articleAuthorId: EntityId | null;
  pageNum: number;
  pageSize: number;
}

export interface CommentRepliesResult {
  list: CommentItem[];
  total: number;
  pageNum: number;
  pageSize: number;
}

export interface AdminCommentItem {
  id: EntityId;
  articleId: EntityId;
  articleTitle: string;
  userId: EntityId | null;
  username: string;
  avatar: string;
  level: 1 | 2;
  rootCommentId: EntityId | null;
  content: string;
  isTop: boolean;
  likeCount: number;
  replyCount: number;
  status: number;
  createdAt: string;
}

export interface AdminCommentsResult {
  list: AdminCommentItem[];
  total: number;
  pageNum: number;
  pageSize: number;
}
