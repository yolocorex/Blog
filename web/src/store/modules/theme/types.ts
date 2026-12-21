/*
 * @Description: 主题状态切片类型定义（区分用户偏好 mode 与实际渲染 resolvedTheme）
 */

import type { ResolvedTheme, ThemeAccent, ThemeMode } from '@/theme';

export interface ConfigState {
  /** 用户选择的主题模式：浅色 / 暗色 / 跟随系统 */
  mode: ThemeMode;
  /** 实际渲染生效的主题 */
  resolvedTheme: ResolvedTheme;
  /** 个性化主色预设 */
  accent: ThemeAccent;
  /** 派生便捷标记（等价于 resolvedTheme === 'dark'） */
  isDark: boolean;
}
