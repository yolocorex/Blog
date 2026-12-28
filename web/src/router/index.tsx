/*
 * @Description: 前后台静态基座与后端驱动动态路由工厂（纯函数可重入，无模块级状态污染）
 */

import { lazy, Suspense } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { Skeleton } from 'antd';
import ErrorPage from '@/components/ErrorPage';
import type { ComponentMap, RouteItem } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';
import { flattenPageRoutes } from '@/utils/menuTree';

import ClientLayout from '@/layout/client';
import AdminLayout from '@/layout/admin';

// 前台懒加载页面
const ArticleExplorer = lazy(() => import('@/pages/client/ArticleExplorer'));
const ArticleDetail = lazy(() => import('@/pages/client/ArticleDetail'));
const Notify = lazy(() => import('@/pages/client/Notify'));
const LifeNotes = lazy(() => import('@/pages/client/LifeNotes'));
const Profile = lazy(() => import('@/pages/client/Profile'));
const Favorites = lazy(() => import('@/pages/client/Favorites'));
const Follows = lazy(() => import('@/pages/client/Follows'));

// 后台懒加载页面
const Dashboard = lazy(() => import('@/pages/admin/Dashboard'));
const Articles = lazy(() => import('@/pages/admin/Articles'));
const ArticleReviews = lazy(() => import('@/pages/admin/ArticleReviews'));
const Users = lazy(() => import('@/pages/admin/Users'));
const Tags = lazy(() => import('@/pages/admin/Tags'));
const Categories = lazy(() => import('@/pages/admin/Categories'));
const OperationLogs = lazy(() => import('@/pages/admin/OperationLogs'));
const Roles = lazy(() => import('@/pages/admin/Roles'));
const Routes = lazy(() => import('@/pages/admin/Routes'));
const Dictionaries = lazy(() => import('@/pages/admin/Dictionaries'));
const ApiDocs = lazy(() => import('@/pages/admin/ApiDocs'));
const Comments = lazy(() => import('@/pages/admin/Comments'));
const Announcements = lazy(() => import('@/pages/admin/Announcements'));
const SiteSettings = lazy(() => import('@/pages/admin/SiteSettings'));

/**
 * 为懒加载路由组件包裹 Suspense 骨架屏，消除切页闪烁
 *
 * @param component React 元素
 * @returns 带 Suspense 兜底的 JSX 元素
 */
const withLoadingComponent = (component: JSX.Element) => (
  <Suspense fallback={<Skeleton active />}>{component}</Suspense>
);

/**
 * 普通登录态 UX 守卫（供个人中心、我的收藏等已登录用户通用页面使用）
 */
const RequireLogin = ({ children }: { children: JSX.Element }) => {
  const { userId, username } = useAppSelector((state) => state.userInfo);
  return userId || username ? children : <Navigate to="/" replace />;
};

/** 兼容旧版 /friends?tab=... 地址，自动重定向至统一站内信工作区 */
const FriendsRedirect = () => {
  const [searchParams] = useSearchParams();
  const raw = searchParams.get('tab');
  const sub = raw === 'received' || raw === 'sent' || raw === 'discover' ? raw : 'friends';
  return <Navigate to={`/notify?tab=friends&sub=${sub}`} replace />;
};

/**
 * 后台路由 UX 权限守卫（真正安全边界由后端 API 独立校验）
 */
const RequireAuth = ({ children }: { children: JSX.Element }) => {
  const { username, role, roleCode } = useAppSelector((state) => state.userInfo);
  const isAdmin = roleCode === 'super_admin' || roleCode === 'admin' || role === 1 || role === 2;
  return username && isAdmin ? children : <Navigate to="/" replace />;
};

/** 后端路由 component 字符串到前端懒加载组件的映射表 */
const componentMap: ComponentMap = {
  ArticleExplorer: (name: string) =>
    withLoadingComponent(<ArticleExplorer slug={name} key={name} />),
  Notify: withLoadingComponent(<Notify />),
  LifeNotes: withLoadingComponent(<LifeNotes />),
  Profile: withLoadingComponent(<Profile />),
  Favorites: withLoadingComponent(<Favorites />),
  Follows: withLoadingComponent(<Follows />),

  Dashboard: withLoadingComponent(<Dashboard />),
  Articles: withLoadingComponent(<Articles />),
  ArticleReviews: withLoadingComponent(<ArticleReviews />),
  Users: withLoadingComponent(<Users />),
  Tags: withLoadingComponent(<Tags />),
  Categories: withLoadingComponent(<Categories />),
  OperationLogs: withLoadingComponent(<OperationLogs />),
  Roles: withLoadingComponent(<Roles />),
  Routes: withLoadingComponent(<Routes />),
  Dictionaries: withLoadingComponent(<Dictionaries />),
  ApiDocs: withLoadingComponent(<ApiDocs />),
  Comments: withLoadingComponent(<Comments />),
  Announcements: withLoadingComponent(<Announcements />),
  SiteSettings: withLoadingComponent(<SiteSettings />)
};

/**
 * 每次调用均构造全新的静态基座路由数组，保证 transformRoutes 100% 纯函数可重入
 *
 * @returns 静态基础路由表副本
 */
export const createBaseRoutes = (): RouteObject[] => [
  {
    path: '/',
    element: <ClientLayout />,
    errorElement: <ErrorPage />,
    children: [
      {
        index: true,
        element: withLoadingComponent(<ArticleExplorer slug="" />)
      },
      {
        path: 'article/:id',
        element: withLoadingComponent(<ArticleDetail />)
      },
      {
        path: 'profile',
        element: <RequireLogin>{withLoadingComponent(<Profile />)}</RequireLogin>
      },
      {
        path: 'favorites',
        element: <RequireLogin>{withLoadingComponent(<Favorites />)}</RequireLogin>
      },
      {
        path: 'follows',
        element: <RequireLogin>{withLoadingComponent(<Follows />)}</RequireLogin>
      },
      {
        path: 'friends',
        element: (
          <RequireLogin>
            <FriendsRedirect />
          </RequireLogin>
        )
      },
      {
        path: 'notify',
        element: <RequireLogin>{withLoadingComponent(<Notify />)}</RequireLogin>
      }
    ]
  },
  { path: '*', element: <Navigate to="/" replace /> }
];

/**
 * 将后端 /app/init 下发的路由列表与静态基座合并，生成全新的 React Router 路由表
 *
 * @param allRoutes 后端按当前角色下发的路由配置数组
 * @returns 全新构造的 RouteObject[]（不修改任何模块级全局状态）
 */
export const transformRoutes = (allRoutes: RouteItem[]): RouteObject[] => {
  const nextRoutes = createBaseRoutes();
  const clientChildren = nextRoutes[0]?.children ?? [];
  const pageRoutes = flattenPageRoutes(allRoutes);

  const adminPages = pageRoutes.filter((r) => r.meta.type === 'admin');
  const defaultAdminTarget = adminPages.some((r) => r.path === 'dashboard')
    ? '/admin/dashboard'
    : adminPages[0]
      ? `/admin/${adminPages[0].path}`
      : '/admin/dashboard';

  const adminChildren: RouteObject[] = [
    { index: true, element: <Navigate to={defaultAdminTarget} replace /> }
  ];

  const existingClientPaths = new Set(
    clientChildren
      .map((child) => (typeof child.path === 'string' ? child.path : ''))
      .filter(Boolean)
  );

  pageRoutes.forEach((route: RouteItem) => {
    if (route.component === 'Directory') return;
    const component = componentMap[route.component];
    if (!component) return;

    const element = typeof component === 'function' ? component(route.name) : component;

    if (
      route.meta.type === 'category' ||
      route.meta.type === 'header' ||
      route.meta.type === 'normal'
    ) {
      if (existingClientPaths.has(route.path)) return;
      existingClientPaths.add(route.path);
      clientChildren.push({
        path: route.path,
        element
      });
    } else if (route.meta.type === 'admin') {
      adminChildren.push({
        path: route.path,
        element
      });
    }
  });

  if (adminChildren.length > 1) {
    adminChildren.push({
      path: '*',
      element: <Navigate to={defaultAdminTarget} replace />
    });

    const adminRoute: RouteObject = {
      path: '/admin',
      element: (
        <RequireAuth>
          <AdminLayout />
        </RequireAuth>
      ),
      errorElement: <ErrorPage />,
      children: adminChildren
    };

    nextRoutes.splice(1, 0, adminRoute);
  }

  return nextRoutes;
};
