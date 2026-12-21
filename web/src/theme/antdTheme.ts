/*
 * @Description: Ant Design 5 Cupertino (macOS / iOS) 主题令牌桥接配置
 */

import { theme as antdTheme, type ThemeConfig } from 'antd';
import { DEFAULT_THEME_ACCENT, THEME_ACCENTS, THEME_PALETTE } from './constants';
import type { ResolvedTheme, ThemeAccent } from './types';

/**
 * 按当前生效主题与个性化主色预设生成 Ant Design 5 ConfigProvider 主题配置
 */
export function getAntdThemeConfig(
  resolvedTheme: ResolvedTheme,
  accent: ThemeAccent = DEFAULT_THEME_ACCENT
): ThemeConfig {
  const palette = THEME_PALETTE[resolvedTheme];
  const accentTokens = THEME_ACCENTS[accent] || THEME_ACCENTS[DEFAULT_THEME_ACCENT];
  const isDark = resolvedTheme === 'dark';
  const primary = isDark ? accentTokens.dark : accentTokens.light;
  const primarySoft = isDark ? accentTokens.darkSoft : accentTokens.lightSoft;
  const primaryOutline = isDark ? accentTokens.darkOutline : accentTokens.lightOutline;

  return {
    algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: primary,
      colorInfo: primary,
      colorLink: primary,
      colorSuccess: palette.success,
      colorWarning: palette.warning,
      colorError: palette.error,
      colorBgLayout: palette.bgLayout,
      colorBgContainer: palette.bgContainer,
      colorBgElevated: palette.bgElevated,
      colorText: palette.textPrimary,
      colorTextSecondary: palette.textSecondary,
      colorBorder: palette.borderPrimary,
      colorBorderSecondary: palette.borderSecondary,
      controlOutline: primaryOutline,
      borderRadius: 10,
      borderRadiusLG: 14,
      borderRadiusSM: 8,
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"
    },
    components: {
      Layout: {
        bodyBg: palette.bgLayout,
        headerBg: 'transparent',
        siderBg: palette.bgSidebar,
        triggerBg: palette.bgSidebar,
        triggerColor: palette.textSecondary
      },
      Menu: {
        itemBorderRadius: 10,
        itemMarginInline: 8,
        itemMarginBlock: 4,
        itemBg: 'transparent',
        subMenuItemBg: 'transparent',
        darkItemBg: 'transparent',
        darkSubMenuItemBg: 'transparent',
        darkItemSelectedBg: primarySoft,
        itemSelectedBg: primarySoft,
        itemHoverBg: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(28, 37, 34, 0.04)',
        itemSelectedColor: primary
      },
      Breadcrumb: {
        itemColor: palette.textSecondary,
        lastItemColor: palette.textPrimary,
        linkColor: palette.textSecondary,
        linkHoverColor: primary,
        separatorColor: isDark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(28, 37, 34, 0.34)'
      },
      Button: {
        borderRadius: 10,
        borderRadiusSM: 8,
        primaryShadow: `0 2px 10px ${primaryOutline}`
      },
      Card: {
        colorBgContainer: palette.bgContainer,
        borderRadiusLG: 14
      },
      Table: {
        borderRadius: 12,
        headerBg: isDark ? '#1C222B' : '#F4F6F2',
        rowHoverBg: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F2F5F1'
      },
      Modal: {
        contentBg: palette.bgElevated,
        headerBg: palette.bgElevated,
        borderRadiusLG: 16
      },
      Drawer: {
        colorBgElevated: palette.bgContainer
      },
      Popover: {
        colorBgElevated: palette.bgElevated
      },
      Segmented: {
        trackBg: isDark ? 'rgba(139, 148, 158, 0.22)' : 'rgba(28, 37, 34, 0.08)',
        itemSelectedBg: isDark ? '#2D3540' : '#FFFFFF',
        itemColor: palette.textSecondary,
        itemSelectedColor: palette.textPrimary
      }
    }
  };
}
