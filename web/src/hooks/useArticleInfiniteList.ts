/*
 * @Description: 稳定的游标无限滚动文章列表 Hook（单实例 IntersectionObserver、防乱序版本号锁与 enabled 开关）
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ArticleSearchResult } from '@/types/app/common';

/** 无限列表接口统一返回结构 */
interface InfiniteResult<T> {
  list: T[];
  hasMore: ArticleSearchResult['hasMore'];
  nextCursor?: ArticleSearchResult['nextCursor'];
}

/**
 * 游标无限滚动文章列表 Hook
 *
 * 设计不变量：
 * 1. IntersectionObserver 仅在挂载及 root/rootMargin 变化时创建一次，通过 ref 读取最新回调，避免每次 loading 切换重复销毁重建；
 * 2. queryKey 切换时立即递增 requestVersionRef 使在途旧请求自动失效，杜绝慢请求覆盖新条件数据；
 * 3. 使用 loadingRef 同步锁防止首屏或快速滚动时同一页并发重复请求。
 *
 * @param params 查询配置（queryKey、query、fetcher、enabled、root、rootMargin）
 * @returns 已加载列表、loading 状态、hasMore 状态及底部哨兵 sentinelRef
 */
export function useArticleInfiniteList<
  Q extends { lastId?: string; lastSortValue?: number | string },
  T
>(params: {
  queryKey: string;
  query: Q;
  fetcher: (params: Q) => Promise<InfiniteResult<T>>;
  enabled?: boolean;
  root?: Element | null;
  rootMargin?: string;
}) {
  const { queryKey, query, fetcher, enabled = true, root = null, rootMargin = '200px' } = params;

  const [list, setList] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const cursorRef = useRef<ArticleSearchResult['nextCursor']>(null);
  const requestVersionRef = useRef(0);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // 将易变入参收敛至 ref，确保 Observer 与 loadMore 回调引用绝对稳定
  const queryRef = useRef(query);
  const fetcherRef = useRef(fetcher);
  const enabledRef = useRef(enabled);
  queryRef.current = query;
  fetcherRef.current = fetcher;
  enabledRef.current = enabled;

  const loadMore = useCallback(async () => {
    if (!enabledRef.current || loadingRef.current || !hasMoreRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    const currentVersion = ++requestVersionRef.current;

    try {
      const result = await fetcherRef.current({
        ...queryRef.current,
        ...(cursorRef.current || {})
      });

      // 丢弃已过期的旧版本响应
      if (currentVersion !== requestVersionRef.current) return;

      setList((prev) => [...prev, ...result.list]);
      hasMoreRef.current = result.hasMore;
      setHasMore(result.hasMore);
      cursorRef.current = result.nextCursor ?? null;
    } catch {
      // 请求被取消或异常时停止自动重试循环，避免哨兵处于视口内触发死循环
      if (currentVersion === requestVersionRef.current) {
        hasMoreRef.current = false;
        setHasMore(false);
      }
    } finally {
      if (currentVersion === requestVersionRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  // queryKey 或 enabled 变化时重置列表并触发首屏加载
  useEffect(() => {
    requestVersionRef.current += 1;
    cursorRef.current = null;
    loadingRef.current = false;
    hasMoreRef.current = true;
    setList([]);
    setLoading(false);
    setHasMore(true);

    if (enabled) {
      void loadMore();
    }
  }, [queryKey, enabled, loadMore]);

  // 整个生命周期仅维护一个 IntersectionObserver 实例
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { root, rootMargin }
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [root, rootMargin, loadMore]);

  return {
    list,
    loading,
    hasMore,
    sentinelRef
  };
}
