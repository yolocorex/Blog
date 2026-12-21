/*
 * @Description: 主题偏好持久化、旧缓存平滑迁移、系统主题解析与跨标签页实时同步
 */

import { logger } from '@/utils/logger';
import { DEFAULT_THEME_ACCENT, DEFAULT_THEME_MODE, THEME_STORAGE_KEY } from './constants';
import type { PersistedThemeConfig, ResolvedTheme, ThemeAccent, ThemeMode } from './types';

/**
 * 校验输入是否为合法的 ThemeMode
 */
export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

/**
 * 校验输入是否为合法的 ThemeAccent
 */
export function isValidThemeAccent(value: unknown): value is ThemeAccent {
  return value === 'pine' || value === 'amber' || value === 'iris' || value === 'ocean';
}

/**
 * 读取操作系统当前是否偏好深色模式（SSR/测试环境自动安全降级为 false）
 */
export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * 将用户偏好模式解析为实际生效的主题（light / dark）
 */
export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return mode;
}

/**
 * 从持久化字符串解析 ThemeMode（平滑兼容历史 `{ isDark: boolean }` 结构）
 */
export function parseStoredThemeMode(raw: string | null): ThemeMode {
  if (!raw) return DEFAULT_THEME_MODE;

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedThemeConfig> & { isDark?: unknown };
    if (isValidThemeMode(parsed.mode)) {
      return parsed.mode;
    }
    // 兼容历史版本存储格式 `{ isDark: boolean }`，自动迁移为显式 light/dark 模式
    if (typeof parsed.isDark === 'boolean') {
      return parsed.isDark ? 'dark' : 'light';
    }
  } catch {
    logger.warn('Failed to parse theme_config from localStorage, fallback to default mode');
  }

  return DEFAULT_THEME_MODE;
}

/**
 * 从持久化字符串解析 ThemeAccent
 */
export function parseStoredThemeAccent(raw: string | null): ThemeAccent {
  if (!raw) return DEFAULT_THEME_ACCENT;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedThemeConfig>;
    if (isValidThemeAccent(parsed.accent)) {
      return parsed.accent;
    }
  } catch {
    // 忽略解析异常，回退默认主色
  }
  return DEFAULT_THEME_ACCENT;
}

/**
 * 从 localStorage 读取主题模式
 */
export function loadThemeMode(): ThemeMode {
  try {
    return parseStoredThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

/**
 * 从 localStorage 读取个性化主色预设
 */
export function loadThemeAccent(): ThemeAccent {
  try {
    return parseStoredThemeAccent(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_ACCENT;
  }
}

/**
 * 将主题模式与主色预设一起持久化至 localStorage
 */
export function saveThemeConfig(mode: ThemeMode, accent: ThemeAccent): void {
  try {
    const payload: PersistedThemeConfig = { mode, accent };
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    logger.warn('Failed to persist theme_config to localStorage');
  }
}

/**
 * 将主题模式持久化至 localStorage（保留既有主色预设）
 */
export function saveThemeMode(mode: ThemeMode): void {
  saveThemeConfig(mode, loadThemeAccent());
}

/**
 * 订阅跨标签页主题变更事件（当其他标签页修改 theme_config 时自动同步明暗与主色）
 */
export function subscribeThemeStorageSync(
  onConfigChange: (mode: ThemeMode, accent: ThemeAccent) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    onConfigChange(parseStoredThemeMode(event.newValue), parseStoredThemeAccent(event.newValue));
  };

  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
}
