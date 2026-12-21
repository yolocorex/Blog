import type {
  EntityId,
  ArticleSearchParams,
  ArticleSearchResult,
  ViewArticleDetailResult
} from '@/types/app/common';

export interface OutputArticle {
  Request: { ids?: string };
  Config: { responseType: 'blob' };
  Response: Blob;
}

export interface UploadArticle {
  Request: FormData;
}

export interface GetArticleList {
  Request: ArticleSearchParams;
  Response: ArticleSearchResult;
}

export interface ViewArticleDetail {
  Request: {
    articleId: EntityId; // 文章雪花 ID
    userId?: EntityId | null; // 已弃用：服务端仅从鉴权上下文读取身份
  };
  Response: ViewArticleDetailResult;
}

export interface ViewReport {
  Request: {
    articleId: EntityId; // 文章雪花 ID（路径参数）
  };
}

export interface ToggleArticleFavorite {
  Request: {
    articleIds: EntityId[];
    action: 'add' | 'remove';
  };
}

export interface GetArticles {
  Request: {
    pageNum: number;
    pageSize: number;
    keyword?: string;
    tagId?: EntityId;
    categoryId?: EntityId;
    author?: string;
    status?: number;
    isTop?: boolean;
    sort?: 'new' | 'hot';
    publishTimeRange?: string;
  };
  Response: {
    list: ArticleSearchResult['list'];
    total: number;
    pageNum?: number;
    pageSize?: number;
  };
}

export type PublishArticle = UploadArticle;

export interface UploadImage {
  Request: FormData;
  Response: {
    imageUrls: string[];
  };
}

export interface ReviewArticle {
  Request: {
    action: 'approve' | 'reject';
    remark?: string;
  };
  Response: {
    id: EntityId;
    status: number;
    reviewRemark: string | null;
    reviewedBy: EntityId;
    reviewedAt: string;
  };
}
