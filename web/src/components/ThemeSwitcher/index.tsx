/*
 * @Description: 精简双态明暗主题切换按钮（仅浅/暗切换；首次无本地偏好时底层自动静默跟随系统，全站主题色由超管在后台外观配置管理）
 */

import { memo, useRef } from 'react';
import { Tooltip } from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useTheme } from '@/hooks/useTheme';

interface ThemeSwitcherProps {
  /** 保留向后兼容签名 */
  showAccentPicker?: boolean;
  size?: 'small' | 'middle' | 'large';
  showSystemOption?: boolean;
}

const ThemeSwitcher = (_props: ThemeSwitcherProps) => {
  const { resolvedTheme, toggleThemeByNode } = useTheme();
  const btnRef = useRef<HTMLButtonElement>(null);

  const isDark = resolvedTheme === 'dark';

  return (
    <Tooltip title={isDark ? '切换为浅色模式' : '切换为暗色模式'}>
      <button
        ref={btnRef}
        type="button"
        className="yolo-header-icon-btn"
        aria-label={isDark ? '切换为浅色模式' : '切换为暗色模式'}
        onClick={() => toggleThemeByNode(btnRef.current)}
      >
        {isDark ? <SunOutlined /> : <MoonOutlined />}
      </button>
    </Tooltip>
  );
};

export default memo(ThemeSwitcher);
