/*
 * @Description: 前台顶栏 Header 容器（桌面与移动抽屉统一支持最多三级菜单树，同步亮暗主题）
 */

import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { MenuProps } from 'antd';
import { config } from '@/config';
import type { RouteItem } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';
import { buildRouteTree } from '@/utils/menuTree';
import Left from './Left';
import Navbar from './Navbar';
import Right from './Right';

type MenuItem = Required<MenuProps>['items'][number];

export function renderClientMenuTree(tree: RouteItem[]): MenuItem[] {
  return tree.map((node) => {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    if (hasChildren || node.nodeType === 'directory' || node.component === 'Directory') {
      return {
        key: `dir:${node.id}`,
        label: node.meta.title,
        children: node.children ? renderClientMenuTree(node.children) : []
      } as MenuItem;
    }
    return {
      key: '/' + node.path,
      label: <Link to={'/' + node.path}>{node.meta.title}</Link>
    } as MenuItem;
  });
}

const Header = () => {
  const { headerRoutes } = useAppSelector((state) => state.navigation);
  const { resolvedTheme } = useAppSelector((state) => state.theme);

  const menuItems = useMemo<MenuItem[]>(() => {
    const tree = buildRouteTree(headerRoutes);
    return [{ label: <Link to="/">首页</Link>, key: '/' }, ...renderClientMenuTree(tree)];
  }, [headerRoutes]);

  return (
    <div className="header-container">
      <Left
        systemName={config.CLIENT_SYSTEM_NAME}
        menuItems={menuItems}
        path="/"
        menuTheme={resolvedTheme}
        width={15}
      />
      <Navbar menuItems={menuItems} />
      <Right />
    </div>
  );
};

export default memo(Header);
