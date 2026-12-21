/*
 * @Description: 后台管理表格通用状态 Hook（统一分页、查询缓存、勾选行管理、空页回退与 try/finally loading 保障）
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TablePaginationConfig, TableProps } from 'antd';

type TableRowSelection<T extends object = object> = TableProps<T>['rowSelection'];

export interface AdminTablePageResult<T> {
  list: T[];
  total: number;
}

export interface UseAdminTableOptions<TData extends object, TSearch extends object> {
  /** 分页拉取函数（接收查询条件 + pageNum/pageSize） */
  fetcher: (
    params: Partial<TSearch> & { pageNum: number; pageSize: number }
  ) => Promise<AdminTablePageResult<TData>>;
  /** 默认每页条数 */
  defaultPageSize?: number;
  /** 可选行勾选属性定制（例如禁用内置标签勾选） */
  getCheckboxProps?: (record: TData) => { disabled?: boolean };
}

/**
 * 封装后台管理列表页的通用表格逻辑，根除重复样板与异常时 loading 永久卡死问题
 */
export function useAdminTable<TData extends object, TSearch extends object>({
  fetcher,
  defaultPageSize = 10,
  getCheckboxProps
}: UseAdminTableOptions<TData, TSearch>) {
  const [dataSource, setDataSource] = useState<TData[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [pagination, setPagination] = useState({
    pageNum: 1,
    pageSize: defaultPageSize,
    total: 0
  });

  const searchValuesRef = useRef<Partial<TSearch>>({});
  const paginationRef = useRef(pagination);
  paginationRef.current = pagination;

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const fetchList = useCallback(
    async (
      nextSearch?: Partial<TSearch>,
      nextPageNum?: number,
      nextPageSize?: number
    ): Promise<void> => {
      const search = nextSearch !== undefined ? nextSearch : searchValuesRef.current;
      searchValuesRef.current = search;

      const pageNum = nextPageNum ?? paginationRef.current.pageNum;
      const pageSize = nextPageSize ?? paginationRef.current.pageSize;

      setLoading(true);
      try {
        const { list, total } = await fetcherRef.current({
          ...search,
          pageNum,
          pageSize
        });

        // 删除当前页最后一条记录后自动回退到第 1 页
        if (total > 0 && list.length === 0 && pageNum > 1) {
          const fallback = await fetcherRef.current({
            ...search,
            pageNum: 1,
            pageSize
          });
          setPagination({ pageNum: 1, pageSize, total: fallback.total });
          setDataSource(fallback.list);
          return;
        }

        setPagination({ pageNum, pageSize, total });
        setDataSource(list);
      } catch {
        // 错误提示已由全局 HTTP 响应拦截器统一处理，此处吞并避免触发未捕获 Promise 拒绝
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // 首次挂载拉取第一页数据
  useEffect(() => {
    void fetchList({}, 1, defaultPageSize);
  }, [fetchList, defaultPageSize]);

  const handleSearch = useCallback(
    (values: TSearch) => {
      void fetchList(values, 1, paginationRef.current.pageSize);
    },
    [fetchList]
  );

  const handleTableChange = useCallback(
    (nextPagination: TablePaginationConfig) => {
      const pageNum = nextPagination.current || 1;
      const pageSize = nextPagination.pageSize || paginationRef.current.pageSize;
      void fetchList(searchValuesRef.current, pageNum, pageSize);
    },
    [fetchList]
  );

  const reload = useCallback(
    (resetToFirstPage = false) => {
      const targetPage = resetToFirstPage ? 1 : paginationRef.current.pageNum;
      void fetchList(searchValuesRef.current, targetPage, paginationRef.current.pageSize);
    },
    [fetchList]
  );

  const clearSelection = useCallback(() => {
    setSelectedRowKeys([]);
  }, []);

  const selectedIds = useMemo(() => selectedRowKeys.map(String), [selectedRowKeys]);

  const rowSelection: TableRowSelection<TData> = useMemo(
    () => ({
      selectedRowKeys,
      fixed: 'left',
      onChange: (keys) => setSelectedRowKeys(keys),
      ...(getCheckboxProps ? { getCheckboxProps } : {})
    }),
    [selectedRowKeys, getCheckboxProps]
  );

  const tablePagination: TablePaginationConfig = useMemo(
    () => ({
      current: pagination.pageNum,
      pageSize: pagination.pageSize,
      total: pagination.total,
      showSizeChanger: true,
      showQuickJumper: true,
      showTotal: (total) => `共 ${total} 条`
    }),
    [pagination]
  );

  return {
    dataSource,
    loading,
    pagination,
    tablePagination,
    selectedRowKeys,
    selectedIds,
    rowSelection,
    handleSearch,
    handleTableChange,
    reload,
    clearSelection
  };
}
