/*
 * @Author: yolo
 * @Date: 2025-09-18 14:47:02
 * @LastEditors: yolo
 * @LastEditTime: 2025-12-15 04:22:21
 * @FilePath: /web/src/pages/client/ArticleExplorer/FilterBar.tsx
 * @Description: 文章列表筛选条件（排序 / 标签）。
 */

import { memo, useState, useEffect } from 'react';
import { Select } from 'antd';
import api from '@/api';

interface FilterBarProps {
  categoryId: string;
  sort: string;
  tagId: string;
  handleSort: (type: 'new' | 'hot') => void;
  handleTagChange: (tagId: string) => void;
}

const FilterBar = ({ categoryId, sort, tagId, handleSort, handleTagChange }: FilterBarProps) => {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    if (categoryId) {
      api.categoryApi.getTagsByCategory({ categoryId }).then((res) => {
        const datas = res.data || [];
        const newOptions: typeof options = [];
        datas.forEach((item) => {
          newOptions.push({
            value: String(item.id),
            label: item.name
          });
        });
        setOptions([{ value: '', label: '全部' }, ...newOptions]);
      });
    }
  }, [categoryId]);

  return (
    <header className="list-header">
      <nav className="list-nav">
        <span
          className={sort === 'new' ? 'new-sort-btn active-sort' : 'new-sort-btn'}
          onClick={() => handleSort('new')}
        >
          最新
        </span>
        <span
          className={sort === 'hot' ? 'hot-sort-btn active-sort' : 'hot-sort-btn'}
          onClick={() => handleSort('hot')}
        >
          热度
        </span>
      </nav>
      {categoryId ? (
        <Select
          showSearch
          className="sub-tags"
          classNames={{ popup: { root: 'sub-tags-popup' } }}
          defaultValue=""
          value={tagId}
          optionFilterProp="label"
          onChange={handleTagChange}
          options={options}
        />
      ) : (
        ''
      )}
    </header>
  );
};

export default memo(FilterBar);
