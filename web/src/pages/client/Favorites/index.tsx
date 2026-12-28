/*
 * @Description: 我的收藏页（1040px 宽幅双卡片布局：顶部收藏概览 Hero 卡片 + 底部筛选与收藏列表工作区）
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Spin, Checkbox, Button, Select, Empty } from 'antd';
import { CloseCircleOutlined, CompassOutlined, StarOutlined } from '@ant-design/icons';
import { useLocalLoading } from '@/hooks/useLocalLoading';
import { useArticleInfiniteList } from '@/hooks/useArticleInfiniteList';
import PreviewArticle from '@/components/PreviewArticle';
import type { ArticleSearchParams, ArticleSearchResult } from '@/types/app/common';
import api from '@/api';
import styles from './index.module.scss';

const Favorites = () => {
  const { modal, message } = App.useApp();
  const navigate = useNavigate();
  const [loading, withLoading] = useLocalLoading();

  const [categoryId, setCategoryId] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [queryKeySuffix, setQueryKeySuffix] = useState<number>(0);

  const queryKey = `favorites:category:${categoryId}|refresh:${queryKeySuffix}`;

  const getArticles = async (params: ArticleSearchParams) => {
    const res = await api.favoriteApi.getFavoriteArticles(params);
    const { list, nextCursor, hasMore } = res.data;
    return {
      list,
      nextCursor,
      hasMore
    };
  };

  const { list, sentinelRef } = useArticleInfiniteList<
    ArticleSearchParams,
    { article: ArticleSearchResult['list'][number] }
  >({
    queryKey,
    query: categoryId ? { categoryId, limit: 20 } : { limit: 20 },
    fetcher: getArticles
  });

  const [options, setOptions] = useState<{ value: string; label: string }[]>([
    {
      label: '全部分类',
      value: ''
    }
  ]);

  useEffect(() => {
    api.favoriteApi.getCategoriesByFavorite().then((res) => {
      const categoryList = res.data || [];
      setOptions([
        { label: '全部分类', value: '' },
        ...categoryList.map((item) => ({ label: item.name, value: String(item.id) }))
      ]);
    });
  }, []);

  const handleCategoryChange = (id: string) => {
    setSelectedIds([]);
    setCategoryId(id);
  };

  const handleCheckboxChange = (id: string) => {
    setSelectedIds((prevSelected) =>
      prevSelected.includes(id) ? prevSelected.filter((item) => item !== id) : [...prevSelected, id]
    );
  };

  const batchCancel = () => {
    modal.confirm({
      title: '系统提示',
      content: `确认取消收藏选中的 ${selectedIds.length} 篇文章吗？`,
      okText: '确认',
      cancelText: '取消',
      async onOk() {
        const res = await withLoading(
          api.articleApi.toggleArticleFavorite({
            articleIds: selectedIds,
            action: 'remove'
          })
        );
        message.success(res.message);
        setSelectedIds([]);
        setQueryKeySuffix((prev) => prev + 1);
      },
      onCancel() {}
    });
  };

  const allVisibleIds = list.map((favorite) => favorite.article.id);
  const isAllSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.includes(id));
  const isIndeterminate =
    selectedIds.length > 0 &&
    !isAllSelected &&
    allVisibleIds.some((id) => selectedIds.includes(id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allVisibleIds);
    }
  };

  const categoryCount = Math.max(0, options.length - 1);

  return (
    <div className={styles.favoritesPage}>
      <Spin spinning={loading} wrapperClassName={styles.spinWrapper}>
        <div className={styles.headerCard}>
          <div className={styles.titleGroup}>
            <h1 className={styles.pageTitle}>
              <StarOutlined />
              <span>我的收藏</span>
            </h1>
            <span className={styles.pageSubtitle}>
              整理与回顾你收藏的精选技术文章，支持按分类筛选与批量管理
            </span>
          </div>

          <div className={styles.statsGroup}>
            <div className={styles.statPill}>
              <span className={styles.statValue}>{list.length}</span>
              <span className={styles.statLabel}>当前展示</span>
            </div>

            <div className={styles.statPill}>
              <span className={styles.statValue}>{categoryCount}</span>
              <span className={styles.statLabel}>涉及分类</span>
            </div>
          </div>
        </div>

        <div className={styles.contentCard}>
          {(list.length > 0 || categoryId !== '' || options.length > 1) && (
            <div className={styles.toolbar}>
              <div className={styles.toolbarLeft}>
                <Select
                  className={styles.categorySelect}
                  showSearch
                  value={categoryId}
                  optionFilterProp="label"
                  onChange={handleCategoryChange}
                  options={options}
                />

                {list.length > 0 && (
                  <Checkbox
                    className={styles.selectAll}
                    checked={isAllSelected}
                    indeterminate={isIndeterminate}
                    onChange={handleToggleSelectAll}
                  >
                    {selectedIds.length > 0 ? `已选 ${selectedIds.length} 篇` : '全选本页'}
                  </Checkbox>
                )}
              </div>

              <Button
                danger
                shape="round"
                icon={<CloseCircleOutlined />}
                disabled={selectedIds.length === 0}
                onClick={batchCancel}
              >
                批量取消收藏{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
              </Button>
            </div>
          )}

          {list.length > 0 ? (
            <div className={styles.favoriteList}>
              {list.map((favorite) => {
                const articleId = favorite.article.id;
                const isSelected = selectedIds.includes(articleId);
                return (
                  <div
                    className={`favorites-card-row ${styles.favoriteItem} ${isSelected ? styles.favoriteItemSelected : ''}`}
                    key={articleId}
                  >
                    <div
                      className={`favorites-card-check ${styles.selectCell}`}
                      onClick={() => handleCheckboxChange(articleId)}
                    >
                      <Checkbox
                        aria-label={`选择文章 ${favorite.article.title}`}
                        checked={isSelected}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => handleCheckboxChange(articleId)}
                      />
                    </div>
                    <PreviewArticle article={favorite.article} />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.emptyWrap}>
              <Empty
                description={categoryId ? '该分类下暂无收藏文章' : '你还没有收藏任何文章'}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              >
                <Button
                  type="primary"
                  shape="round"
                  icon={<CompassOutlined />}
                  onClick={() => navigate('/')}
                >
                  去首页发现好文章
                </Button>
              </Empty>
            </div>
          )}

          <div ref={sentinelRef} style={{ height: 1 }} />
        </div>
      </Spin>
    </div>
  );
};

export default Favorites;
