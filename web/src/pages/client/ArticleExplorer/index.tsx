/*
 * @Author: yolo
 * @Date: 2025-09-12 10:07:21
 * @LastEditors: yolo
 * @LastEditTime: 2026-01-27 04:17:19
 * @FilePath: /web/src/pages/client/ArticleExplorer/index.tsx
 * @Description: 文章分类查询页面
 */

import { useState } from 'react';
import { useAppSelector } from '@/store/hooks';
import FilterBar from './FilterBar';
import PreviewList from './PreviewList';

const ArticleExplorer = ({ slug }: { slug: string }) => {
  const [sort, setSort] = useState<'new' | 'hot'>('new');
  const [tagId, setTagId] = useState<string>('');
  const { categoryRoutes } = useAppSelector((state) => state.navigation);

  const categoryId = slug
    ? (categoryRoutes.find((route) => route.name === slug)?.meta.categoryId ?? '')
    : '';

  return (
    <>
      <FilterBar
        categoryId={categoryId}
        sort={sort}
        tagId={tagId}
        handleSort={(type: 'new' | 'hot') => setSort(type)}
        handleTagChange={(nextTagId: string) => setTagId(nextTagId)}
      />
      <PreviewList categoryId={categoryId} sort={sort} tagId={tagId} />
    </>
  );
};

export default ArticleExplorer;
