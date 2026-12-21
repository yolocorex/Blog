import { http } from '@/api/http';
import type {
  OutputArticle,
  UploadArticle,
  GetArticleList,
  ViewArticleDetail,
  ViewReport,
  ToggleArticleFavorite,
  GetArticles,
  PublishArticle,
  UploadImage,
  ReviewArticle
} from './types';

/** 导出文章（支持单个、批量与全量导出） */
export const outputArticles = (params: OutputArticle['Request'], config: OutputArticle['Config']) =>
  http.get<OutputArticle['Response'], OutputArticle['Request'], true>({
    url: '/articles/export',
    params,
    config,
    customizeOpt: { fullResponseData: true }
  });

/** 导入 Markdown 文件创建文章 */
export const uploadArticle = (params: UploadArticle['Request']) =>
  http.post<{ id: string }>({
    url: '/articles/import',
    params,
    config: { timeout: 30000 }
  });

/** 前台按分类、标签、排序、关键字游标滚动查询文章列表 */
export const getArticleList = (params: GetArticleList['Request']) =>
  http.get<GetArticleList['Response']>({
    url: '/articles',
    params
  });

/** 获取单篇文章详情（前台阅读，正文以 AES-256-GCM 密文信封下发） */
export const viewArticleDetail = (data: ViewArticleDetail['Request']) =>
  http.get<ViewArticleDetail['Response']>({
    url: `/articles/${data.articleId}`
  });

/** 后台/作者编辑专用：获取单篇文章原始 Markdown 源码（仅作者本人或超级管理员可调用） */
export const getAdminArticleSource = (articleId: string) =>
  http.get<ViewArticleDetail['Response']>({
    url: `/admin/articles/${articleId}/source`
  });

/** 文章阅读量上报（关闭自动取消，防止路由切换 abort 杀掉在途上报） */
export const reportArticleView = (data: ViewReport['Request']) =>
  http.post({
    url: `/articles/${data.articleId}/views`,
    customizeOpt: { autoCancelRequests: false }
  });

/** 文章收藏/取消收藏（单篇走幂等 PUT/DELETE，多篇走批量 POST） */
export const toggleArticleFavorite = (params: ToggleArticleFavorite['Request']) => {
  if (params.articleIds.length === 1 && params.articleIds[0]) {
    const articleId = params.articleIds[0];
    return params.action === 'add'
      ? http.put({ url: `/favorites/${articleId}` })
      : http.delete({ url: `/favorites/${articleId}` });
  }
  return http.post({
    url: '/favorites/batch',
    params
  });
};

/** 获取热门文章排行榜 */
export const getHotArticles = (params: { pageNum: number; pageSize: number }) =>
  http.get<GetArticles['Response']>({
    url: '/articles/hot',
    params
  });

/** 后台分页查询文章列表 */
export const getAllArticles = (params: GetArticles['Request']) =>
  http.get<GetArticles['Response']>({
    url: '/admin/articles',
    params
  });

/** 删除单篇或批量文章 */
export const deleteArticles = (params: { ids: string[] }) => {
  if (params.ids.length === 1 && params.ids[0]) {
    return http.delete({ url: `/articles/${params.ids[0]}` });
  }
  return http.post({
    url: '/articles/batch-delete',
    params
  });
};

/** 上传 Markdown 文章配图至统一上传域 */
export const uploadImage = (params: UploadImage['Request']) =>
  http.post<UploadImage['Response']>({
    url: '/uploads/article-images',
    params,
    config: { timeout: 30000 }
  });

/** 在线发布/保存文章 */
export const publishArticle = (params: PublishArticle['Request']) =>
  http.post<{ id: string }>({
    url: '/articles',
    params,
    config: { ignoreLoading: false, timeout: 30000 }
  });

/** 编辑文章 */
export const updateArticle = (params: FormData, id: string) =>
  http.put({
    url: `/articles/${id}`,
    params,
    config: { ignoreLoading: false, timeout: 30000 }
  });

/** 超级管理员审核文章（通过或驳回） */
export const reviewArticle = (id: string, params: ReviewArticle['Request']) =>
  http.patch<ReviewArticle['Response']>({
    url: `/admin/articles/${id}/review`,
    params
  });
