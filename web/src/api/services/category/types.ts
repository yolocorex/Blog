import type { EntityId } from '@/types/app/common';

export interface GetTagsByCategory {
  Request: { categoryId: EntityId };
  Response: {
    id: EntityId;
    name: string;
    articleCount: number;
  }[];
}

export interface GetCategories {
  Request: {
    pageNum?: number; // 当前页码
    pageSize?: number; // 每页条数
    name?: string; // 分类名称搜索
    createDate?: string; // 创建时间范围
  };
  Response: {
    list: {
      id: EntityId;
      name: string;
      slug: string;
      icon: string;
      description?: string;
      sortOrder?: number;
      createdAt: string;
    }[];
    total: number;
    pageNum?: number;
    pageSize?: number;
  };
}
