/*
 * @Description: 后台企业级多页签状态机与前后台三级菜单树纯函数单元测试
 */

import { describe, it, expect } from 'vitest';
import {
  closeAllTabs,
  closeLeftTabs,
  closeOtherTabs,
  closeRightTabs,
  closeTab,
  ensureTabOpened,
  reorderTabs,
  type AdminTabItem
} from '@/layout/admin/adminTabsUtils';
import {
  analyzeSubtree,
  buildBreadcrumbTrail,
  buildRouteTree,
  calcNodeDepthMap,
  flattenPageRoutes,
  MAX_MENU_DEPTH
} from '@/utils/menuTree';
import type { RouteItem } from '@/types/app/common';

const BASE_TABS: AdminTabItem[] = [
  { key: '/admin/dashboard', path: 'dashboard', title: '首页', affix: true },
  { key: '/admin/articles', path: 'articles', title: '文章管理' },
  { key: '/admin/categories', path: 'categories', title: '分类管理' },
  { key: '/admin/roles', path: 'roles', title: '角色权限' }
];

describe('Admin Enterprise Multi-Tabs Engine', () => {
  it('opens new tab or updates existing tab title without duplicating', () => {
    const added = ensureTabOpened(BASE_TABS, {
      key: '/admin/routes',
      path: 'routes',
      title: '路由菜单'
    });
    expect(added).toHaveLength(5);

    const updated = ensureTabOpened(added, {
      key: '/admin/dashboard',
      path: 'dashboard',
      title: '首页',
      icon: 'HomeOutlined',
      affix: true
    });
    expect(updated).toHaveLength(5);
    expect(updated[0]?.icon).toBe('HomeOutlined');
  });

  it('protects affix home tab and switches active key properly when closing tabs', () => {
    const tryCloseHome = closeTab(BASE_TABS, '/admin/dashboard', '/admin/dashboard');
    expect(tryCloseHome.tabs).toHaveLength(4);
    expect(tryCloseHome.nextActiveKey).toBe('/admin/dashboard');

    const closeActiveMiddle = closeTab(BASE_TABS, '/admin/categories', '/admin/categories');
    expect(closeActiveMiddle.tabs.map((t) => t.key)).toEqual([
      '/admin/dashboard',
      '/admin/articles',
      '/admin/roles'
    ]);
    expect(closeActiveMiddle.nextActiveKey).toBe('/admin/roles');
  });

  it('supports close other, left, right, and all tabs while preserving affix tab', () => {
    const left = closeLeftTabs(BASE_TABS, '/admin/categories', '/admin/articles');
    expect(left.tabs.map((t) => t.key)).toEqual([
      '/admin/dashboard',
      '/admin/categories',
      '/admin/roles'
    ]);
    expect(left.nextActiveKey).toBe('/admin/categories');

    const right = closeRightTabs(BASE_TABS, '/admin/articles', '/admin/roles');
    expect(right.tabs.map((t) => t.key)).toEqual(['/admin/dashboard', '/admin/articles']);
    expect(right.nextActiveKey).toBe('/admin/articles');

    const others = closeOtherTabs(BASE_TABS, '/admin/roles');
    expect(others.tabs.map((t) => t.key)).toEqual(['/admin/dashboard', '/admin/roles']);
    expect(others.nextActiveKey).toBe('/admin/roles');

    const all = closeAllTabs(BASE_TABS);
    expect(all.tabs.map((t) => t.key)).toEqual(['/admin/dashboard']);
    expect(all.nextActiveKey).toBe('/admin/dashboard');
  });

  it('reorders movable tabs via drag-and-drop without displacing affix tab', () => {
    const moved = reorderTabs(BASE_TABS, '/admin/roles', '/admin/articles');
    expect(moved.map((t) => t.key)).toEqual([
      '/admin/dashboard',
      '/admin/roles',
      '/admin/articles',
      '/admin/categories'
    ]);

    // 尝试将普通页签拖到固定首页位置时，固定首页仍锁定在下标 0
    const clamped = reorderTabs(BASE_TABS, '/admin/roles', '/admin/dashboard');
    expect(clamped[0]?.key).toBe('/admin/dashboard');
    expect(clamped[1]?.key).toBe('/admin/roles');

    // 固定首页本身不可拖动
    const affixMove = reorderTabs(BASE_TABS, '/admin/dashboard', '/admin/roles');
    expect(affixMove).toBe(BASE_TABS);
  });
});

describe('3-Level Menu Tree Utilities', () => {
  const flatRoutes: RouteItem[] = [
    {
      id: '100',
      path: 'system',
      name: 'systemDir',
      component: 'Directory',
      nodeType: 'directory',
      parentId: null,
      sortOrder: 2,
      meta: { title: '系统治理', type: 'admin' }
    },
    {
      id: '101',
      path: 'security',
      name: 'securityDir',
      component: 'Directory',
      nodeType: 'directory',
      parentId: '100',
      sortOrder: 1,
      meta: { title: '安全审计', type: 'admin' }
    },
    {
      id: '102',
      path: 'operation-logs',
      name: 'operationLogs',
      component: 'OperationLogs',
      nodeType: 'menu',
      parentId: '101',
      sortOrder: 1,
      meta: { title: '操作日志', type: 'admin' }
    },
    {
      id: '11',
      path: 'dashboard',
      name: 'dashboard',
      component: 'Dashboard',
      nodeType: 'menu',
      parentId: null,
      sortOrder: 1,
      meta: { title: '首页', type: 'admin' }
    }
  ];

  it('builds sorted 3-level tree and extracts only concrete page routes for React Router', () => {
    expect(MAX_MENU_DEPTH).toBe(3);
    const tree = buildRouteTree(flatRoutes);
    expect(tree).toHaveLength(2);
    expect(tree[0]?.id).toBe('11');
    expect(tree[1]?.id).toBe('100');
    expect(tree[1]?.children?.[0]?.children?.[0]?.id).toBe('102');

    const pages = flattenPageRoutes(tree);
    expect(pages.map((p) => p.id)).toEqual(['11', '102']);
  });

  it('computes node depth map and subtree height accurately for parent selection guards', () => {
    const depthMap = calcNodeDepthMap(flatRoutes);
    expect(depthMap.get('100')).toBe(1);
    expect(depthMap.get('101')).toBe(2);
    expect(depthMap.get('102')).toBe(3);

    const analysis = analyzeSubtree(flatRoutes, '100');
    expect(analysis.subtreeHeight).toBe(3);
    expect(Array.from(analysis.descendants)).toEqual(['101', '102']);
  });

  it('builds 1~3 level breadcrumb trail with clickable home root', () => {
    const deepTrail = buildBreadcrumbTrail(flatRoutes, '/admin/operation-logs');
    expect(deepTrail.map((item) => item.title)).toEqual([
      '首页',
      '系统治理',
      '安全审计',
      '操作日志'
    ]);
    expect(deepTrail[0]?.path).toBe('/admin/dashboard');
    expect(deepTrail[1]?.path).toBeUndefined();
    expect(deepTrail[3]?.isLeaf).toBe(true);

    const homeTrail = buildBreadcrumbTrail(flatRoutes, '/admin/dashboard');
    expect(homeTrail.map((item) => item.title)).toEqual(['首页']);
  });
});
