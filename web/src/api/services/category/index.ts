import { http } from '@/api/http';
import type { GetTagsByCategory, GetCategories } from './types';

/** 查询指定分类下关联的全部标签 */
export const getTagsByCategory = (data: GetTagsByCategory['Request']) =>
  http.get<GetTagsByCategory['Response']>({
    url: `/categories/${data.categoryId}/tags`
  });

/** 创建文章分类 */
export const createCategory = (params: {
  name: string;
  slug: string;
  icon: string;
  description?: string;
  sortOrder?: number;
}) =>
  http.post<{ id: string }>({
    url: '/categories',
    params
  });

/** 分页查询文章分类列表 */
export const getCategories = (params: GetCategories['Request']) =>
  http.get<GetCategories['Response']>({
    url: '/categories',
    params
  });

/** 修改单个文章分类 */
export const updateCategory = (data: {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description?: string;
  sortOrder?: number;
}) => {
  const { id, ...params } = data;
  return http.put({
    url: `/categories/${id}`,
    params
  });
};

/** 删除单个或批量文章分类 */
export const deleteCategory = (params: { ids: string[] }) => {
  if (params.ids.length === 1 && params.ids[0]) {
    return http.delete({ url: `/categories/${params.ids[0]}` });
  }
  return http.post({
    url: '/categories/batch-delete',
    params
  });
};
