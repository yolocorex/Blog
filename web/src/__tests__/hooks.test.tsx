import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAdminTable } from '@/hooks/useAdminTable';
import { useArticleInfiniteList } from '@/hooks/useArticleInfiniteList';

// 模拟 jsdom 缺失的 IntersectionObserver
class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

describe('useAdminTable', () => {
  it('always resets loading state in finally even when fetcher throws', async () => {
    const failingFetcher = vi.fn().mockRejectedValue(new Error('network error'));

    const { result } = renderHook(() =>
      useAdminTable<{ id: string }, { keyword?: string }>({ fetcher: failingFetcher })
    );

    await waitFor(() => {
      expect(failingFetcher).toHaveBeenCalledTimes(1);
      expect(result.current.loading).toBe(false);
    });
  });

  it('automatically falls back to page 1 when current page becomes empty after deletion', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ list: [{ id: '1' }], total: 11 })
      .mockResolvedValueOnce({ list: [], total: 10 })
      .mockResolvedValueOnce({ list: [{ id: '1' }], total: 10 });

    const { result } = renderHook(() =>
      useAdminTable<{ id: string }, Record<string, unknown>>({ fetcher })
    );

    await waitFor(() => expect(result.current.dataSource).toHaveLength(1));

    act(() => {
      result.current.handleTableChange({ current: 2, pageSize: 10 });
    });

    await waitFor(() => {
      expect(result.current.pagination.pageNum).toBe(1);
      expect(result.current.pagination.total).toBe(10);
      expect(result.current.dataSource).toHaveLength(1);
    });
  });
});

describe('useArticleInfiniteList', () => {
  it('respects enabled=false and skips fetching until enabled', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      list: [{ id: '260053436530167808' }],
      nextCursor: { lastId: '260053436530167808', lastSortValue: 1 },
      hasMore: false
    });

    const { result, rerender } = renderHook(
      ({ enabled, queryKey }) =>
        useArticleInfiniteList<{ keyword?: string; lastId?: string }, { id: string }>({
          queryKey,
          query: { keyword: 'react' },
          fetcher,
          enabled
        }),
      { initialProps: { enabled: false, queryKey: 'k1' } }
    );

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.list).toEqual([]);

    rerender({ enabled: true, queryKey: 'k2' });

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(result.current.list).toHaveLength(1);
      expect(result.current.hasMore).toBe(false);
    });
  });
});
