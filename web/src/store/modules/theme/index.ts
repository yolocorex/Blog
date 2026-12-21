/*
 * @Description: 主题状态 Redux 切片（支持三态模式持久化、历史数据平滑迁移与系统主题同步）
 */

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  getSystemPrefersDark,
  loadThemeAccent,
  loadThemeMode,
  resolveTheme,
  saveThemeConfig,
  type ThemeAccent,
  type ThemeMode
} from '@/theme';
import type { ConfigState } from './types';

function createInitialState(): ConfigState {
  const mode = loadThemeMode();
  const accent = loadThemeAccent();
  const resolvedTheme = resolveTheme(mode, getSystemPrefersDark());
  return {
    mode,
    resolvedTheme,
    accent,
    isDark: resolvedTheme === 'dark'
  };
}

const initialState: ConfigState = createInitialState();

const configSlice = createSlice({
  name: 'config',
  initialState,
  reducers: {
    /**
     * 更新用户主题偏好模式并持久化至 localStorage
     */
    setThemeMode: (state, action: PayloadAction<ThemeMode>) => {
      const mode = action.payload;
      const resolvedTheme = resolveTheme(mode, getSystemPrefersDark());
      state.mode = mode;
      state.resolvedTheme = resolvedTheme;
      state.isDark = resolvedTheme === 'dark';
      saveThemeConfig(mode, state.accent);
    },

    /**
     * 更新个性化主色预设并持久化至 localStorage
     */
    setThemeAccent: (state, action: PayloadAction<ThemeAccent>) => {
      state.accent = action.payload;
      saveThemeConfig(state.mode, action.payload);
    },

    /**
     * 跨标签页同步来自其他标签页的主题配置变更（不重复写回 storage）
     */
    hydrateThemeMode: (
      state,
      action: PayloadAction<ThemeMode | { mode: ThemeMode; accent?: ThemeAccent }>
    ) => {
      const mode = typeof action.payload === 'string' ? action.payload : action.payload.mode;
      const accent =
        typeof action.payload === 'string' ? state.accent : (action.payload.accent ?? state.accent);
      const resolvedTheme = resolveTheme(mode, getSystemPrefersDark());
      state.mode = mode;
      state.accent = accent;
      state.resolvedTheme = resolvedTheme;
      state.isDark = resolvedTheme === 'dark';
    },

    /**
     * 响应操作系统深色偏好变化：仅在用户处于 system 模式时更新生效主题，绝不覆盖用户手动选择
     */
    syncSystemTheme: (state, action: PayloadAction<boolean>) => {
      if (state.mode !== 'system') return;
      const resolvedTheme = resolveTheme('system', action.payload);
      state.resolvedTheme = resolvedTheme;
      state.isDark = resolvedTheme === 'dark';
    },

    /**
     * 兼容便捷操作：直接切换显式暗色/亮色模式
     */
    setIsDark: (state, action: PayloadAction<boolean>) => {
      const mode: ThemeMode = action.payload ? 'dark' : 'light';
      state.mode = mode;
      state.resolvedTheme = mode;
      state.isDark = action.payload;
      saveThemeConfig(mode, state.accent);
    }
  }
});

export const { setThemeMode, setThemeAccent, hydrateThemeMode, syncSystemTheme, setIsDark } =
  configSlice.actions;
export default configSlice.reducer;
