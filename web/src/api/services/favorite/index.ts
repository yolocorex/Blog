import { http } from '@/api/http';
import type { GetFavoriteArticles, GetCategoriesByFavorite } from './types';

/** 游标滚动查询当前用户收藏的文章列表 */
export const getFavoriteArticles = (params: GetFavoriteArticles['Request']) =>
  http.get<GetFavoriteArticles['Response']>({
    url: '/favorites/articles',
    params
  });

/** 查询当前用户收藏文章对应的全部分类 */
export const getCategoriesByFavorite = () =>
  http.get<GetCategoriesByFavorite['Response']>({
    url: '/favorites/categories'
  });

/** 单篇幂等收藏文章 */
export const addFavorite = (articleId: string) => http.put({ url: `/favorites/${articleId}` });

/** 单篇幂等取消收藏文章 */
export const removeFavorite = (articleId: string) =>
  http.delete({ url: `/favorites/${articleId}` });

/** 批量收藏或取消收藏文章 */
export const batchToggleFavorite = (params: { articleIds: string[]; action: 'add' | 'remove' }) =>
  http.post({ url: '/favorites/batch', params });
