/*
 * @Description: 零延迟跨浏览器主题切换引擎（首帧同步写入 CSS 变量 + React 18 startTransition 非阻塞更新 Antd 令牌，杜绝点击短暂无响应）
 */

import { startTransition } from 'react';
import { DEFAULT_THEME_ACCENT } from './constants';
import type { ResolvedTheme, ThemeAccent, ThemeTransitionOrigin } from './types';

interface RunThemeTransitionOptions {
  /** 目标实际生效主题 */
  nextResolvedTheme: ResolvedTheme;
  /** 可选主题主色 */
  nextAccent?: ThemeAccent;
  /** 可选触发位置（保留签名向后兼容） */
  origin?: ThemeTransitionOrigin;
  /** 提交 React/Redux 状态更新的回调 */
  onCommit: () => void;
}

let frameId: number | null = null;

/**
 * 将实际主题与主色预设同步写入文档根节点 `data-theme`、`data-accent` 与原生 `color-scheme`
 */
export function applyThemeToDom(resolvedTheme: ResolvedTheme, accent?: ThemeAccent): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  if (accent) {
    root.dataset.accent = accent;
  } else if (!root.dataset.accent) {
    root.dataset.accent = DEFAULT_THEME_ACCENT;
  }
  root.style.colorScheme = resolvedTheme;
}

/**
 * 执行全浏览器零延迟主题切换：
 * 1. 点击瞬间立即同步更新 `html[data-theme]`（< 1ms 完成全站 CSS 变量切换，彻底消除点击后短暂无响应）；
 * 2. 单帧抑制子元素零散 transition 防止局部闪烁；
 * 3. 通过 React 18 `startTransition` 非阻塞更新 Redux 与 Antd 5 `<ConfigProvider>`，不冻结浏览器主线程。
 */
export function runThemeTransition({
  nextResolvedTheme,
  nextAccent,
  onCommit
}: RunThemeTransitionOptions): void {
  if (typeof document === 'undefined') {
    onCommit();
    return;
  }

  const root = document.documentElement;
  root.dataset.themeSwitching = 'true';
  applyThemeToDom(nextResolvedTheme, nextAccent);

  startTransition(() => {
    onCommit();
  });

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    frameId = window.requestAnimationFrame(() => {
      frameId = window.requestAnimationFrame(() => {
        delete root.dataset.themeSwitching;
        frameId = null;
      });
    });
  } else {
    delete root.dataset.themeSwitching;
  }
}
