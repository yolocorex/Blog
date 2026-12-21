/*
 * @Description: 前端企业级主题模块单测（三态解析、4 套个性主色预设、历史缓存平滑迁移、系统偏好不覆写手动选择、DOM 与 Antd 主题桥接）
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { theme as antdTheme } from 'antd';
import {
  applyThemeToDom,
  DEFAULT_THEME_ACCENT,
  getAntdThemeConfig,
  parseStoredThemeAccent,
  parseStoredThemeMode,
  resolveTheme,
  runThemeTransition,
  THEME_ACCENTS,
  THEME_DARK_PRIMARY_COLOR,
  THEME_PALETTE,
  THEME_PRIMARY_COLOR,
  THEME_TRANSITION_DURATION_MS,
  THEME_TRANSITION_EASING
} from '@/theme';
import themeReducer, { setThemeAccent, setThemeMode, syncSystemTheme } from '@/store/modules/theme';

describe('Enterprise Theme System', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    document.documentElement.style.colorScheme = '';
  });

  it('resolves light / dark / system modes accurately', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('migrates legacy { isDark } storage format smoothly to explicit mode and parses accent', () => {
    expect(parseStoredThemeMode(null)).toBe('system');
    expect(parseStoredThemeMode('{"isDark":true}')).toBe('dark');
    expect(parseStoredThemeMode('{"isDark":false}')).toBe('light');
    expect(parseStoredThemeMode('{"mode":"system"}')).toBe('system');
    expect(parseStoredThemeMode('corrupted-json')).toBe('system');

    expect(parseStoredThemeAccent(null)).toBe(DEFAULT_THEME_ACCENT);
    expect(parseStoredThemeAccent('{"mode":"dark","accent":"iris"}')).toBe('iris');
    expect(parseStoredThemeAccent('{"mode":"dark","accent":"invalid"}')).toBe('pine');
  });

  it('does not overwrite explicit manual mode when OS color scheme changes and persists accent', () => {
    let state = themeReducer(undefined, setThemeMode('light'));
    expect(state).toEqual({
      mode: 'light',
      resolvedTheme: 'light',
      accent: 'pine',
      isDark: false
    });

    state = themeReducer(state, setThemeAccent('amber'));
    expect(state.accent).toBe('amber');

    // 操作系统切至暗色，手动亮色模式不得被覆盖
    state = themeReducer(state, syncSystemTheme(true));
    expect(state).toEqual({
      mode: 'light',
      resolvedTheme: 'light',
      accent: 'amber',
      isDark: false
    });

    // 切回 system 模式后，立即响应操作系统暗色变化
    state = themeReducer(state, setThemeMode('system'));
    state = themeReducer(state, syncSystemTheme(true));
    expect(state).toEqual({
      mode: 'system',
      resolvedTheme: 'dark',
      accent: 'amber',
      isDark: true
    });
  });

  it('applies data-theme, data-accent, and colorScheme to documentElement and aligns Antd tokens', () => {
    applyThemeToDom('dark', 'iris');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.accent).toBe('iris');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    const darkAntd = getAntdThemeConfig('dark', 'iris');
    expect(darkAntd.algorithm).toBe(antdTheme.darkAlgorithm);
    expect(darkAntd.token?.colorPrimary).toBe(THEME_ACCENTS.iris.dark);
    expect(darkAntd.token?.colorBgContainer).toBe(THEME_PALETTE.dark.bgContainer);

    const lightAntd = getAntdThemeConfig('light', 'pine');
    expect(lightAntd.algorithm).toBe(antdTheme.defaultAlgorithm);
    expect(lightAntd.token?.colorPrimary).toBe(THEME_ACCENTS.pine.light);
    expect(lightAntd.token?.colorBgLayout).toBe(THEME_PALETTE.light.bgLayout);
  });

  it('uses Ink & Pine palette and performs zero-lag instant theme switch', () => {
    expect(THEME_PRIMARY_COLOR).toBe('#0D9488');
    expect(THEME_DARK_PRIMARY_COLOR).toBe('#2DD4BF');
    expect(THEME_PALETTE.light.bgLayout).toBe('#F6F7F4');
    expect(THEME_PALETTE.dark.bgLayout).toBe('#0D1117');
    expect(THEME_TRANSITION_DURATION_MS).toBe(520);
    expect(THEME_TRANSITION_EASING).toBe('cubic-bezier(0.32, 0.72, 0, 1)');

    let committed = false;
    runThemeTransition({
      nextResolvedTheme: 'dark',
      onCommit: () => {
        committed = true;
      }
    });
    expect(committed).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
