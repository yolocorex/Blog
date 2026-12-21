/*
 * @Description: 通用数据字典加载 Hook（内存缓存 + 主动失效 + 离线兜底）
 */

import { useCallback, useEffect, useState } from 'react';
import api from '@/api';
import type { DictOptionItem } from '@/api/services/dict';

const dictMemoryCache = new Map<string, DictOptionItem[]>();

/**
 * 清除内存字典缓存（字典后台更新后调用，保障页面即时同步）
 */
export function invalidateClientDictCache(code?: string): void {
  if (code) {
    dictMemoryCache.delete(code);
  } else {
    dictMemoryCache.clear();
  }
}

export function useDict(codes: string[]) {
  const key = codes.slice().sort().join(',');
  const [dictMap, setDictMap] = useState<Record<string, DictOptionItem[]>>(() => {
    const initial: Record<string, DictOptionItem[]> = {};
    for (const c of codes) {
      if (dictMemoryCache.has(c)) initial[c] = dictMemoryCache.get(c)!;
    }
    return initial;
  });
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (force = false) => {
      if (!key) return;
      const codeList = key.split(',').filter(Boolean);
      const missing = force ? codeList : codeList.filter((c) => !dictMemoryCache.has(c));

      if (missing.length === 0) {
        const next: Record<string, DictOptionItem[]> = {};
        for (const c of codeList) next[c] = dictMemoryCache.get(c) || [];
        setDictMap(next);
        return;
      }

      setLoading(true);
      try {
        const res = await api.dictApi.getPublicDictBatch(missing);
        for (const [c, items] of Object.entries(res.data || {})) {
          dictMemoryCache.set(c, items);
        }
        const next: Record<string, DictOptionItem[]> = {};
        for (const c of codeList) next[c] = dictMemoryCache.get(c) || [];
        setDictMap(next);
      } catch {
        // Fail-Open：调用方保留本地兜底常量映射
      } finally {
        setLoading(false);
      }
    },
    [key]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const getItem = useCallback(
    (code: string, value: string | number | undefined | null) => {
      if (value === undefined || value === null) return undefined;
      return (dictMap[code] || []).find((item) => item.value === String(value));
    },
    [dictMap]
  );

  return { dictMap, loading, getItem, reload: () => load(true) };
}
