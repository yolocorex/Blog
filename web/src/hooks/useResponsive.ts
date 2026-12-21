/*
 * @Description: 通用响应式断点 Hook（与 src/assets/styles/mixins.scss 断点对齐，供后台布局/表格/弹窗/抽屉复用）
 */

import { Grid } from 'antd';

export interface ResponsiveState {
  /** <= 767px（移动端 H5） */
  isMobile: boolean;
  /** 768px ~ 1199px（平板端） */
  isTablet: boolean;
  /** >= 1200px（桌面端） */
  isDesktop: boolean;
  /** 自适应弹窗宽度 */
  modalWidth: (preferredPx?: number) => string;
  /** 自适应抽屉宽度 */
  drawerWidth: (preferredPx?: number) => string;
}

export function useResponsive(): ResponsiveState {
  const screens = Grid.useBreakpoint();
  // Antd 断点: md >= 768px, xl >= 1200px；SSR/测试初始对象为空时默认视为桌面端避免抖动
  const hasMeasured = Object.keys(screens).length > 0;
  const isMobile = hasMeasured ? !screens.md : false;
  const isDesktop = hasMeasured ? Boolean(screens.xl) : true;
  const isTablet = hasMeasured ? Boolean(screens.md) && !screens.xl : false;

  return {
    isMobile,
    isTablet,
    isDesktop,
    modalWidth: (preferredPx = 580) =>
      isMobile ? 'calc(100vw - 24px)' : `min(${preferredPx}px, calc(100vw - 32px))`,
    drawerWidth: (preferredPx = 680) => (isMobile ? '100vw' : `min(${preferredPx}px, 100vw)`)
  };
}
