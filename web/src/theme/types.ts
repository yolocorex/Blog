/*
 * @Description: 前端主题系统核心类型定义（支持浅色 / 暗色 / 跟随系统三态模式）
 */

/** 用户选择的主题偏好模式 */
export type ThemeMode = 'light' | 'dark' | 'system';

/** 实际渲染生效的主题 */
export type ResolvedTheme = 'light' | 'dark';

/** 个性化主题主色预设：墨韵松青 / 琥珀暖橘 / 靛紫星云 / 经典海蓝 */
export type ThemeAccent = 'pine' | 'amber' | 'iris' | 'ocean';

/** 持久化至 localStorage 的主题配置结构 */
export interface PersistedThemeConfig {
  mode: ThemeMode;
  accent?: ThemeAccent;
}

/** 主题波纹切换动画原点坐标（视口坐标 px） */
export interface ThemeTransitionOrigin {
  x: number;
  y: number;
}
