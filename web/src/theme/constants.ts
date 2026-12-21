/*
 * @Description: Cupertino (macOS / iOS) 主题系统全局常量与明暗核心色板令牌（供 CSS/Antd/ECharts 共享）
 */

import type { ResolvedTheme, ThemeAccent, ThemeMode } from './types';

/** 主题偏好持久化键名（与 index.html 防 FOUC 内联脚本保持严格一致） */
export const THEME_STORAGE_KEY = 'theme_config';

/** 默认主题偏好模式：首次访问跟随操作系统明暗设置 */
export const DEFAULT_THEME_MODE: ThemeMode = 'system';

/** 默认个性化主色预设：墨韵松青（更具个人博客辨识度） */
export const DEFAULT_THEME_ACCENT: ThemeAccent = 'pine';

/** 全局柔和叠化过渡时长（毫秒） */
export const THEME_TRANSITION_DURATION_MS = 520;

/** 不支持 View Transitions API 时的跨系统/浏览器 CSS 平滑降级时长（毫秒） */
export const THEME_FALLBACK_TRANSITION_MS = 360;

/** 阻尼缓动曲线 */
export const THEME_TRANSITION_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

/** 4 套精选个性主题色板（浅/深双模式分别校色，保证对比度 >= WCAG AA） */
export const THEME_ACCENTS: Record<
  ThemeAccent,
  {
    key: ThemeAccent;
    label: string;
    swatch: string;
    light: string;
    lightHover: string;
    lightSoft: string;
    lightOutline: string;
    dark: string;
    darkHover: string;
    darkSoft: string;
    darkOutline: string;
  }
> = {
  pine: {
    key: 'pine',
    label: '墨韵松青',
    swatch: '#0D9488',
    light: '#0D9488',
    lightHover: '#0F766E',
    lightSoft: 'rgba(13, 148, 136, 0.12)',
    lightOutline: 'rgba(13, 148, 136, 0.24)',
    dark: '#2DD4BF',
    darkHover: '#5EEAD4',
    darkSoft: 'rgba(45, 212, 191, 0.18)',
    darkOutline: 'rgba(45, 212, 191, 0.28)'
  },
  amber: {
    key: 'amber',
    label: '琥珀暖橘',
    swatch: '#D97706',
    light: '#D97706',
    lightHover: '#B45309',
    lightSoft: 'rgba(217, 119, 6, 0.12)',
    lightOutline: 'rgba(217, 119, 6, 0.24)',
    dark: '#FBBF24',
    darkHover: '#FCD34D',
    darkSoft: 'rgba(251, 191, 36, 0.18)',
    darkOutline: 'rgba(251, 191, 36, 0.28)'
  },
  iris: {
    key: 'iris',
    label: '靛紫星云',
    swatch: '#6366F1',
    light: '#6366F1',
    lightHover: '#4F46E5',
    lightSoft: 'rgba(99, 102, 241, 0.12)',
    lightOutline: 'rgba(99, 102, 241, 0.24)',
    dark: '#818CF8',
    darkHover: '#A5B4FC',
    darkSoft: 'rgba(129, 140, 248, 0.20)',
    darkOutline: 'rgba(129, 140, 248, 0.30)'
  },
  ocean: {
    key: 'ocean',
    label: '经典海蓝',
    swatch: '#007AFF',
    light: '#007AFF',
    lightHover: '#0066D6',
    lightSoft: 'rgba(0, 122, 255, 0.12)',
    lightOutline: 'rgba(0, 122, 255, 0.22)',
    dark: '#0A84FF',
    darkHover: '#409CFF',
    darkSoft: 'rgba(10, 132, 255, 0.20)',
    darkOutline: 'rgba(10, 132, 255, 0.28)'
  }
};

export const THEME_ACCENT_LIST = Object.values(THEME_ACCENTS);

/** 默认主题主色（墨韵松青：浅色 #0D9488 / 深色 #2DD4BF） */
export const THEME_PRIMARY_COLOR = THEME_ACCENTS.pine.light;
export const THEME_DARK_PRIMARY_COLOR = THEME_ACCENTS.pine.dark;

/** 明暗双模式核心表面与文本色板（微暖宣白纸感浅色 + 深海墨韵深色） */
export const THEME_PALETTE: Record<
  ResolvedTheme,
  {
    primary: string;
    success: string;
    warning: string;
    error: string;
    bgLayout: string;
    bgSidebar: string;
    bgContainer: string;
    bgElevated: string;
    borderPrimary: string;
    borderSecondary: string;
    textPrimary: string;
    textSecondary: string;
    chartAxisLine: string;
    chartSplitLine: string;
    chartTooltipBg: string;
    chartTooltipBorder: string;
  }
> = {
  light: {
    primary: '#0D9488',
    success: '#16A34A',
    warning: '#D97706',
    error: '#E11D48',
    bgLayout: '#F6F7F4',
    bgSidebar: '#F0F2EC',
    bgContainer: '#FFFFFF',
    bgElevated: '#FFFFFF',
    borderPrimary: 'rgba(28, 37, 34, 0.12)',
    borderSecondary: 'rgba(28, 37, 34, 0.07)',
    textPrimary: '#1A201E',
    textSecondary: '#57635F',
    chartAxisLine: '#CBD5D0',
    chartSplitLine: '#E4EAE6',
    chartTooltipBg: 'rgba(255, 255, 255, 0.96)',
    chartTooltipBorder: 'rgba(28, 37, 34, 0.12)'
  },
  dark: {
    primary: '#2DD4BF',
    success: '#34D399',
    warning: '#FBBF24',
    error: '#FB7185',
    bgLayout: '#0D1117',
    bgSidebar: '#131920',
    bgContainer: '#161B22',
    bgElevated: '#21262D',
    borderPrimary: 'rgba(240, 246, 252, 0.13)',
    borderSecondary: 'rgba(240, 246, 252, 0.08)',
    textPrimary: '#EEF3F0',
    textSecondary: '#9AA8A3',
    chartAxisLine: '#3B464F',
    chartSplitLine: '#232B34',
    chartTooltipBg: 'rgba(22, 27, 34, 0.96)',
    chartTooltipBorder: 'rgba(240, 246, 252, 0.14)'
  }
};
