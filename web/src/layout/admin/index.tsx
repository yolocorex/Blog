/*
 * @Description: 后台管理响应式布局容器（最多三级菜单树 + 企业级多标签页栏 + Cupertino 毛玻璃顶栏 + H5 自适应）
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserOutlined,
  DesktopOutlined,
  LogoutOutlined,
  DashboardOutlined,
  HomeOutlined,
  FileOutlined,
  TagOutlined,
  FolderOpenOutlined,
  AuditOutlined,
  SafetyCertificateOutlined,
  ApartmentOutlined,
  BookOutlined,
  ApiOutlined,
  SettingOutlined,
  AppstoreOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  CommentOutlined,
  NotificationOutlined,
  BgColorsOutlined
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { App, Layout, Menu, Popover, Avatar, Divider, Button, Breadcrumb } from 'antd';
import { Outlet, useNavigate, Link, useLocation } from 'react-router-dom';
import { useAutoCancelRequests } from '@/api/http';
import '@/assets/styles/admin.scss';
import { config } from '@/config';
import type { RouteItem } from '@/types/app/common';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { clearAuthSession } from '@/store/modules/user';
import { useResponsive } from '@/hooks/useResponsive';
import { buildBreadcrumbTrail, buildRouteTree, flattenPageRoutes } from '@/utils/menuTree';
import HeaderLeft from '@/components/Header/Left';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import api from '@/api';
import AdminTabsBar from './AdminTabsBar';
import {
  ADMIN_TABS_STORAGE_KEY,
  closeAllTabs,
  closeLeftTabs,
  closeOtherTabs,
  closeRightTabs,
  closeTab,
  ensureTabOpened,
  reorderTabs,
  type AdminTabItem
} from './adminTabsUtils';

type MenuItem = Required<MenuProps>['items'][number];

const iconMap: Record<string, JSX.Element> = {
  HomeOutlined: <HomeOutlined />,
  DashboardOutlined: <DashboardOutlined />,
  FileOutlined: <FileOutlined />,
  UserOutlined: <UserOutlined />,
  TagOutlined: <TagOutlined />,
  FolderOpenOutlined: <FolderOpenOutlined />,
  AuditOutlined: <AuditOutlined />,
  SafetyCertificateOutlined: <SafetyCertificateOutlined />,
  ApartmentOutlined: <ApartmentOutlined />,
  BookOutlined: <BookOutlined />,
  ApiOutlined: <ApiOutlined />,
  SettingOutlined: <SettingOutlined />,
  AppstoreOutlined: <AppstoreOutlined />,
  CommentOutlined: <CommentOutlined />,
  NotificationOutlined: <NotificationOutlined />,
  BgColorsOutlined: <BgColorsOutlined />
};

function renderAdminMenuTree(nodes: RouteItem[]): MenuItem[] {
  return nodes.map((route) => {
    const icon = route.meta.icon ? iconMap[route.meta.icon] : undefined;
    const hasChildren = Boolean(route.children && route.children.length > 0);
    if (hasChildren || route.nodeType === 'directory' || route.component === 'Directory') {
      return {
        key: `dir:${route.id}`,
        icon,
        label: route.meta.title,
        children: route.children ? renderAdminMenuTree(route.children) : []
      } as MenuItem;
    }
    return {
      key: '/admin/' + route.path,
      icon,
      label: <Link to={'/admin/' + route.path}>{route.meta.title}</Link>
    } as MenuItem;
  });
}

const { Header, Sider, Content } = Layout;

const AdminLayout = () => {
  useAutoCancelRequests();
  const { modal, message } = App.useApp();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { username, avatar, roleName } = useAppSelector((state) => state.userInfo);
  const { adminRoutes } = useAppSelector((state) => state.navigation);
  const { resolvedTheme } = useAppSelector((state) => state.theme);
  const { isDesktop } = useResponsive();
  const [collapsed, setCollapsed] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [refreshSeeds, setRefreshSeeds] = useState<Record<string, number>>({});

  const adminTree = useMemo(() => buildRouteTree(adminRoutes), [adminRoutes]);
  const adminLeafPages = useMemo(() => flattenPageRoutes(adminRoutes), [adminRoutes]);

  const homeRoute = useMemo(
    () => adminLeafPages.find((r) => r.path === 'dashboard') ?? adminLeafPages[0] ?? null,
    [adminLeafPages]
  );

  const affixHomeTab = useMemo<AdminTabItem | null>(
    () =>
      homeRoute
        ? {
            key: `/admin/${homeRoute.path}`,
            path: homeRoute.path,
            title: homeRoute.meta.title || '首页',
            icon: homeRoute.meta.icon,
            affix: true
          }
        : null,
    [homeRoute]
  );

  const [tabs, setTabs] = useState<AdminTabItem[]>(() => {
    try {
      const raw = sessionStorage.getItem(ADMIN_TABS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AdminTabItem[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // 忽略损坏缓存
    }
    return [];
  });

  // 同步当前权限路由表与当前访问路径到多标签列表（自动剔除无权限旧标签并固定首页在首位）
  useEffect(() => {
    if (adminLeafPages.length === 0) return;
    const allowedByKey = new Map<string, RouteItem>();
    for (const r of adminLeafPages) {
      allowedByKey.set(`/admin/${r.path}`, r);
    }

    setTabs((prev) => {
      let next: AdminTabItem[] = [];
      if (affixHomeTab) {
        next.push(affixHomeTab);
      }
      for (const item of prev) {
        if (affixHomeTab && item.key === affixHomeTab.key) continue;
        const matched = allowedByKey.get(item.key);
        if (matched) {
          next.push({
            key: item.key,
            path: matched.path,
            title: matched.meta.title,
            icon: matched.meta.icon,
            affix: false
          });
        }
      }

      const currentMatched = allowedByKey.get(location.pathname);
      if (currentMatched) {
        next = ensureTabOpened(next, {
          key: `/admin/${currentMatched.path}`,
          path: currentMatched.path,
          title: currentMatched.meta.title,
          icon: currentMatched.meta.icon,
          affix: Boolean(affixHomeTab && `/admin/${currentMatched.path}` === affixHomeTab.key)
        });
      }
      return next;
    });
  }, [adminLeafPages, affixHomeTab, location.pathname]);

  useEffect(() => {
    try {
      if (tabs.length > 0) {
        sessionStorage.setItem(ADMIN_TABS_STORAGE_KEY, JSON.stringify(tabs));
      }
    } catch {
      // 隐私模式忽略
    }
  }, [tabs]);

  const menuItems: MenuItem[] = useMemo(() => renderAdminMenuTree(adminTree), [adminTree]);

  const breadcrumbItems = useMemo(() => {
    const trail = buildBreadcrumbTrail(adminRoutes, location.pathname, homeRoute);
    return trail.map((item) => ({
      key: item.key,
      title: item.path ? <Link to={item.path}>{item.title}</Link> : item.title
    }));
  }, [adminRoutes, location.pathname, homeRoute]);

  // 自动展开当前激活子路由所属的所有父级目录菜单
  const defaultOpenKeys = useMemo(() => {
    const parentById = new Map<string, RouteItem>();
    for (const r of adminRoutes) parentById.set(String(r.id), r);
    const current = adminRoutes.find((r) => `/admin/${r.path}` === location.pathname);
    const keys: string[] = [];
    let pid = current?.parentId ? String(current.parentId) : null;
    const guard = new Set<string>();
    while (pid && parentById.has(pid) && !guard.has(pid)) {
      guard.add(pid);
      keys.push(`dir:${pid}`);
      pid = parentById.get(pid)?.parentId ? String(parentById.get(pid)!.parentId) : null;
    }
    return keys;
  }, [adminRoutes, location.pathname]);

  const handleSelectTab = useCallback(
    (key: string) => {
      if (key !== location.pathname) navigate(key);
    },
    [location.pathname, navigate]
  );

  const handleRefreshTab = useCallback(
    (key: string) => {
      if (key !== location.pathname) {
        navigate(key);
      }
      setRefreshSeeds((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
    },
    [location.pathname, navigate]
  );

  const handleCloseTab = useCallback(
    (key: string) => {
      setTabs((prev) => {
        const res = closeTab(prev, key, location.pathname);
        if (res.nextActiveKey !== location.pathname) {
          queueMicrotask(() => navigate(res.nextActiveKey));
        }
        return res.tabs;
      });
    },
    [location.pathname, navigate]
  );

  const handleCloseOthers = useCallback(
    (key: string) => {
      setTabs((prev) => {
        const res = closeOtherTabs(prev, key);
        if (res.nextActiveKey !== location.pathname) {
          queueMicrotask(() => navigate(res.nextActiveKey));
        }
        return res.tabs;
      });
    },
    [location.pathname, navigate]
  );

  const handleCloseLeft = useCallback(
    (key: string) => {
      setTabs((prev) => {
        const res = closeLeftTabs(prev, key, location.pathname);
        if (res.nextActiveKey !== location.pathname) {
          queueMicrotask(() => navigate(res.nextActiveKey));
        }
        return res.tabs;
      });
    },
    [location.pathname, navigate]
  );

  const handleCloseRight = useCallback(
    (key: string) => {
      setTabs((prev) => {
        const res = closeRightTabs(prev, key, location.pathname);
        if (res.nextActiveKey !== location.pathname) {
          queueMicrotask(() => navigate(res.nextActiveKey));
        }
        return res.tabs;
      });
    },
    [location.pathname, navigate]
  );

  const handleCloseAll = useCallback(() => {
    setTabs((prev) => {
      const res = closeAllTabs(prev);
      if (res.nextActiveKey !== location.pathname) {
        queueMicrotask(() => navigate(res.nextActiveKey));
      }
      return res.tabs;
    });
  }, [location.pathname, navigate]);

  const handleReorderTabs = useCallback((fromKey: string, toKey: string) => {
    setTabs((prev) => reorderTabs(prev, fromKey, toKey));
  }, []);

  const handleMenuClick = async (key: 'client' | 'logout') => {
    setPopoverOpen(false);
    if (key === 'client') {
      navigate('/');
    } else if (key === 'logout') {
      const confirmModal = modal.confirm({
        title: '系统提示',
        content: '您确定要退出当前账号吗？',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          try {
            const res = await api.userApi.logout();
            if (res.code === '200') {
              message.success(res.message || '已安全退出登录');
            }
          } catch (err) {
            // 若后端先推 WS LOGOUT 触发清理导致 logout 请求被中止，同样提示已安全退出
            if ((err as { canceled?: boolean } | null)?.canceled) {
              message.success('已安全退出登录');
            }
          } finally {
            confirmModal.destroy();
            navigate('/', { replace: true });
            clearAuthSession(dispatch, { broadcast: true });
          }
        },
        onCancel() {}
      });
    }
  };

  const content = (
    <div className="panel-content">
      <div className="panel-name">
        <strong>{username}</strong>
        {roleName && <div className="panel-role-hint">{roleName}</div>}
      </div>

      <Divider style={{ margin: '8px 0' }} />

      <div className="panel-menu__content">
        <div className="panel-menu__item" onClick={() => void handleMenuClick('client')}>
          <DesktopOutlined />
          <span>返回前台</span>
        </div>

        <div className="panel-menu__item" onClick={() => void handleMenuClick('logout')}>
          <LogoutOutlined />
          <span>退出登录</span>
        </div>
      </div>
    </div>
  );

  const activeRefreshSeed = refreshSeeds[location.pathname] || 0;

  return (
    <Layout className="admin-app-container">
      <Header className="admin-header-container">
        <div className="admin-header-left-group">
          <HeaderLeft
            systemName={config.ADMIN_SYSTEM_NAME}
            menuItems={menuItems}
            path={affixHomeTab?.key || '/admin/dashboard'}
            menuTheme={resolvedTheme}
            width={15}
          />

          {isDesktop && (
            <>
              <Button
                type="text"
                size="small"
                className="admin-sider-toggle"
                aria-label={collapsed ? '展开侧边导航' : '收起侧边导航'}
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed((prev) => !prev)}
              />
              <span className="admin-header-divider" aria-hidden="true" />
              <Breadcrumb className="admin-header-breadcrumb" items={breadcrumbItems} />
            </>
          )}
        </div>

        <div className="admin-header-actions">
          <ThemeSwitcher />

          <Popover
            content={content}
            open={popoverOpen}
            onOpenChange={setPopoverOpen}
            trigger={['hover', 'click']}
            placement="bottomRight"
            classNames={{ root: 'user-popover-panel' }}
            getPopupContainer={() => document.body}
          >
            {avatar ? (
              <img src={avatar} alt={username} className="admin-header-avatar" />
            ) : (
              <Avatar size={34} icon={<UserOutlined />} />
            )}
          </Popover>
        </div>
      </Header>

      <Layout className="admin-app-main">
        {isDesktop && (
          <Sider
            width={220}
            collapsedWidth={76}
            className="admin-app-sider"
            theme={resolvedTheme}
            collapsible
            trigger={null}
            collapsed={collapsed}
            onCollapse={(value) => setCollapsed(value)}
          >
            <Menu
              mode="inline"
              theme={resolvedTheme}
              selectedKeys={[location.pathname]}
              defaultOpenKeys={defaultOpenKeys}
              style={{ height: '100%', borderInlineEnd: 0 }}
              items={menuItems}
            />
          </Sider>
        )}

        <Layout className="admin-content-shell">
          {tabs.length > 0 && (
            <AdminTabsBar
              tabs={tabs}
              activeKey={location.pathname}
              iconMap={iconMap}
              onSelect={handleSelectTab}
              onRefresh={handleRefreshTab}
              onClose={handleCloseTab}
              onCloseOthers={handleCloseOthers}
              onCloseLeft={handleCloseLeft}
              onCloseRight={handleCloseRight}
              onCloseAll={handleCloseAll}
              onReorder={handleReorderTabs}
            />
          )}

          {!isDesktop && breadcrumbItems.length > 0 && (
            <div className="admin-mobile-breadcrumb">
              <Breadcrumb items={breadcrumbItems} />
            </div>
          )}

          <Content className="admin-content-inner">
            <div key={`${location.pathname}:${activeRefreshSeed}`} className="admin-outlet-stage">
              <Outlet />
            </div>
          </Content>
        </Layout>
      </Layout>
    </Layout>
  );
};

export default AdminLayout;
