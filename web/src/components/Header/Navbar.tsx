/*
 * @Description: 前台桌面顶栏导航菜单（支持 1~3 级菜单树高亮联动）
 */

import { memo } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, type MenuProps } from 'antd';

type MenuItem = Required<MenuProps>['items'][number];

interface NavbarProps {
  menuItems: MenuItem[];
}

const Navbar = ({ menuItems }: NavbarProps) => {
  const location = useLocation();

  return (
    <nav className="header-nav">
      <Menu selectedKeys={[location.pathname]} mode="horizontal" items={menuItems} />
    </nav>
  );
};

export default memo(Navbar);
