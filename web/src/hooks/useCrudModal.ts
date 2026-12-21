/*
 * @Description: 后台管理新增/编辑弹窗通用状态 Hook（统一开关、编辑行上下文与 try/finally 提交防抖锁）
 */

import { useCallback, useState } from 'react';

/**
 * 封装新增/编辑模态框状态与提交态管理，防止请求异常时确认按钮 loading 卡死
 */
export function useCrudModal<TRow>() {
  const [open, setOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<TRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openCreate = useCallback(() => {
    setEditingRow(null);
    setOpen(true);
  }, []);

  const openEdit = useCallback((row: TRow) => {
    setEditingRow(row);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const runWithSubmitting = useCallback(async <T>(task: () => Promise<T>): Promise<T> => {
    setSubmitting(true);
    try {
      return await task();
    } finally {
      setSubmitting(false);
    }
  }, []);

  return {
    open,
    editingRow,
    isEdit: editingRow !== null,
    submitting,
    openCreate,
    openEdit,
    close,
    runWithSubmitting
  };
}
