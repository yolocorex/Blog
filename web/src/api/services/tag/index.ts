import { http } from '@/api/http';
import type { GetTags } from './types';

/** 创建文章标签 */
export const createTag = (params: { name: string }) =>
  http.post<{ id: string }>({ url: '/tags', params });

/** 分页查询标签列表 */
export const getTags = (params: GetTags['Request']) =>
  http.get<GetTags['Response']>({ url: '/tags', params });

/** 修改单个文章标签 */
export const updateTag = (data: { id: string; name: string }) => {
  const { id, ...params } = data;
  return http.put({
    url: `/tags/${id}`,
    params
  });
};

/** 删除单个或批量文章标签 */
export const deleteTag = (params: { ids: string[] }) => {
  if (params.ids.length === 1 && params.ids[0]) {
    return http.delete({ url: `/tags/${params.ids[0]}` });
  }
  return http.post({ url: '/tags/batch-delete', params });
};
