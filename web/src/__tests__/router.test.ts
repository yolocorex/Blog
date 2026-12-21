import { describe, expect, it } from 'vitest';
import { createBaseRoutes, transformRoutes } from '@/router';
import type { RouteItem } from '@/types/app/common';

describe('Dynamic router factory & re-entrancy', () => {
  it('returns fresh independent route trees from createBaseRoutes()', () => {
    const treeA = createBaseRoutes();
    const treeB = createBaseRoutes();
    expect(treeA).not.toBe(treeB);
    expect(treeA[0]?.children).not.toBe(treeB[0]?.children);
  });

  it('mounts category and admin dynamic routes without duplicating across repeated calls', () => {
    const dynamicRoutes: RouteItem[] = [
      {
        id: '260053436530167801',
        path: 'frontend',
        name: 'frontend',
        component: 'ArticleExplorer',
        meta: { title: '前端', type: 'category', categoryId: '260053436530167901' }
      },
      {
        id: '260053436530167802',
        path: 'dashboard',
        name: 'dashboard',
        component: 'Dashboard',
        meta: { title: '仪表盘', type: 'admin' }
      }
    ];

    const first = transformRoutes(dynamicRoutes);
    const second = transformRoutes(dynamicRoutes);

    const firstClientChildren = first[0]?.children || [];
    const secondClientChildren = second[0]?.children || [];
    expect(firstClientChildren.length).toBe(secondClientChildren.length);
    expect(firstClientChildren.some((r) => r.path === 'frontend')).toBe(true);

    const adminRoute = first.find((r) => r.path === '/admin');
    expect(adminRoute?.children?.some((r) => r.path === 'dashboard')).toBe(true);
  });

  it('always registers /profile and /favorites in base routes without duplicating dynamic entries', () => {
    const baseClientChildren = createBaseRoutes()[0]?.children || [];
    expect(baseClientChildren.some((r) => r.path === 'profile')).toBe(true);
    expect(baseClientChildren.some((r) => r.path === 'favorites')).toBe(true);

    const dynamicWithProfile: RouteItem[] = [
      {
        id: '14',
        path: 'profile',
        name: 'profile',
        component: 'Profile',
        meta: { title: '个人中心', type: 'normal' }
      },
      {
        id: '15',
        path: 'favorites',
        name: 'favorites',
        component: 'Favorites',
        meta: { title: '我的收藏', type: 'normal' }
      }
    ];
    const mergedClientChildren = transformRoutes(dynamicWithProfile)[0]?.children || [];
    expect(mergedClientChildren.filter((r) => r.path === 'profile')).toHaveLength(1);
    expect(mergedClientChildren.filter((r) => r.path === 'favorites')).toHaveLength(1);
  });
});
