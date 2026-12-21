/*
 * @Description: 主题同步与切换 React Hook（薄桥接层，委托 src/theme 引擎执行 DOM 同步、跨标签同步与波纹过渡）
 */

import { useEffect, useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import {
  hydrateThemeMode,
  setThemeAccent as setThemeAccentAction,
  setThemeMode as setThemeModeAction,
  syncSystemTheme
} from '@/store/modules/theme';
import {
  applyThemeToDom,
  getSystemPrefersDark,
  resolveTheme,
  runThemeTransition,
  subscribeThemeStorageSync,
  type ThemeAccent,
  type ThemeMode,
  type ThemeTransitionOrigin
} from '@/theme';

/**
 * 根组件单点调用的主题同步 Hook：
 * 1. 注册一次操作系统深色偏好监听（仅 mode === 'system' 时生效，绝不覆写用户手动选择）；
 * 2. 注册跨标签页 `storage` 事件监听，保持多标签主题即时一致；
 * 3. 将 Redux `resolvedTheme` 单向同步到 `html[data-theme]` 与 `color-scheme`。
 */
export function useThemeSync(): void {
  const { resolvedTheme, accent } = useAppSelector((state) => state.theme);
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    dispatch(syncSystemTheme(mediaQuery.matches));

    const handleSystemChange = (event: MediaQueryListEvent) => {
      dispatch(syncSystemTheme(event.matches));
    };

    mediaQuery.addEventListener('change', handleSystemChange);
    const unsubscribeStorage = subscribeThemeStorageSync((nextMode, nextAccent) => {
      dispatch(hydrateThemeMode({ mode: nextMode, accent: nextAccent }));
    });

    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange);
      unsubscribeStorage();
    };
  }, [dispatch]);

  useEffect(() => {
    applyThemeToDom(resolvedTheme, accent);
  }, [resolvedTheme, accent]);
}

/**
 * 组件级主题读写、主色预设与波纹切换 Hook
 */
export function useTheme() {
  const { mode, resolvedTheme, accent, isDark } = useAppSelector((state) => state.theme);
  const dispatch = useAppDispatch();

  const setThemeAccent = useCallback(
    (nextAccent: ThemeAccent) => {
      dispatch(setThemeAccentAction(nextAccent));
    },
    [dispatch]
  );

  const applyThemeMode = useCallback(
    (nextMode: ThemeMode, origin?: ThemeTransitionOrigin) => {
      const nextResolved = resolveTheme(nextMode, getSystemPrefersDark());

      // 若实际视觉明暗未变化（例如系统亮色下从 light 切至 system），直接更新偏好无需播放全屏波纹
      if (nextResolved === resolvedTheme) {
        dispatch(setThemeModeAction(nextMode));
        return;
      }

      runThemeTransition({
        nextResolvedTheme: nextResolved,
        origin,
        onCommit: () => {
          dispatch(setThemeModeAction(nextMode));
        }
      });
    },
    [dispatch, resolvedTheme]
  );

  const toggleTheme = useCallback(
    (rawX?: number, rawY?: number) => {
      const nextMode: ThemeMode = isDark ? 'light' : 'dark';
      const origin =
        Number.isFinite(rawX) && Number.isFinite(rawY)
          ? { x: rawX as number, y: rawY as number }
          : undefined;
      applyThemeMode(nextMode, origin);
    },
    [applyThemeMode, isDark]
  );

  const toggleThemeByEvent = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      toggleTheme(event.clientX, event.clientY);
    },
    [toggleTheme]
  );

  const toggleThemeByNode = useCallback(
    (node: HTMLElement | null) => {
      if (!node) {
        toggleTheme();
        return;
      }
      const rect = node.getBoundingClientRect();
      toggleTheme(rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [toggleTheme]
  );

  const setThemeModeByNode = useCallback(
    (nextMode: ThemeMode, node: HTMLElement | null) => {
      if (!node) {
        applyThemeMode(nextMode);
        return;
      }
      const rect = node.getBoundingClientRect();
      applyThemeMode(nextMode, {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      });
    },
    [applyThemeMode]
  );

  return {
    mode,
    resolvedTheme,
    accent,
    isDark,
    setThemeMode: applyThemeMode,
    setThemeAccent,
    setThemeModeByNode,
    toggleTheme,
    toggleThemeByEvent,
    toggleThemeByNode
  };
}
