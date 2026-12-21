import type { EntityId, ArticleSearchResult } from '@/types/app/common';

export interface GetFavoriteArticles {
  Request: {
    categoryId?: EntityId; // 文章分类雪花 ID
    lastId?: EntityId; // 游标最后一条收藏记录 ID
    lastSortValue?: number | string; // 游标最后一条排序值
    limit?: number; // 单次加载条数
  };
  Response: {
    list: { article: ArticleSearchResult['list'][number] }[];
    nextCursor: ArticleSearchResult['nextCursor'];
    hasMore: ArticleSearchResult['hasMore'];
  };
}

export interface GetCategoriesByFavorite {
  Response: {
    id: EntityId;
    name: string;
    articleCount?: number;
  }[];
}
