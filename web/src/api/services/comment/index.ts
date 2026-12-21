/*
 * @Description: 文章评论与后台评论管理 API 服务
 */
import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';
import type {
  AdminCommentsResult,
  ArticleCommentsResult,
  CommentItem,
  CommentRepliesResult
} from './types';

export * from './types';

export const getArticleComments = (
  articleId: EntityId,
  params?: { pageNum?: number; pageSize?: number; sort?: 'hot' | 'latest' }
) => http.get<ArticleCommentsResult>({ url: `/articles/${articleId}/comments`, params });

export const getCommentReplies = (
  commentId: EntityId,
  params?: { pageNum?: number; pageSize?: number }
) => http.get<CommentRepliesResult>({ url: `/comments/${commentId}/replies`, params });

export const createComment = (
  articleId: EntityId,
  params: {
    content: string;
    images?: string[];
    rootCommentId?: EntityId | null;
    parentId?: EntityId | null;
    replyToUserId?: EntityId | null;
  }
) => http.post<CommentItem>({ url: `/articles/${articleId}/comments`, params });

/** 上传单张评论附图（≤ 3MB，支持 PNG/JPG/WEBP/GIF） */
export const uploadCommentImage = (file: File) => {
  const formData = new FormData();
  formData.append('image', file);
  return http.post<{ url: string }>({
    url: '/uploads/comment-images',
    params: formData,
    config: { timeout: 30000, ignoreLoading: true }
  });
};

export const likeComment = (commentId: EntityId) =>
  http.post<{ commentId: EntityId; likedByMe: boolean; likeCount: number }>({
    url: `/comments/${commentId}/like`
  });

export const unlikeComment = (commentId: EntityId) =>
  http.delete<{ commentId: EntityId; likedByMe: boolean; likeCount: number }>({
    url: `/comments/${commentId}/like`
  });

export const pinComment = (commentId: EntityId, isTop: boolean) =>
  http.patch<{ commentId: EntityId; isTop: boolean }>({
    url: `/comments/${commentId}/pin`,
    params: { isTop }
  });

export const deleteComment = (commentId: EntityId) =>
  http.delete<{ commentId: EntityId; removedCount: number }>({
    url: `/comments/${commentId}`
  });

export const getAdminComments = (params?: {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  articleId?: EntityId;
  status?: number | string;
  isTop?: boolean | string;
}) => http.get<AdminCommentsResult>({ url: '/admin/comments', params });

export const updateAdminCommentStatus = (commentId: EntityId, status: 0 | 1) =>
  http.patch<{ commentId: EntityId; status: number }>({
    url: `/admin/comments/${commentId}/status`,
    params: { status }
  });
