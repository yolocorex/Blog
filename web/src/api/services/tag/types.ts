import type { tagItem } from '@/types/app/common';

export interface GetTags {
  Request: {
    pageNum?: number; // 当前页码
    pageSize?: number; // 每页条数
    name?: string; // 标签名称搜索
    createDate?: string; // 创建时间范围
    isBuiltin?: number; // 是否系统内置标签（0 / 1）
  };
  Response: {
    list: (tagItem & { isBuiltin: boolean; articleCount?: number })[];
    total: number;
    pageNum?: number;
    pageSize?: number;
  };
}
