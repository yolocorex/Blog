/*
 * @Description: 前后台通用菜单树构建与最多三级（MAX_MENU_DEPTH = 3）层级纯工具函数
 */

import type { RouteItem } from '@/types/app/common';

export const MAX_MENU_DEPTH = 3;

/**
 * 将扁平路由数组按 parentId 组装为最多 maxDepth（默认 3）级的菜单树
 */
export function buildRouteTree(
  flatRoutes: RouteItem[],
  maxDepth: number = MAX_MENU_DEPTH
): RouteItem[] {
  const nodeMap = new Map<string, RouteItem & { children: RouteItem[] }>();
  for (const item of flatRoutes) {
    nodeMap.set(String(item.id), { ...item, children: [] });
  }

  const getDepth = (id: string): number => {
    let depth = 1;
    let cur = nodeMap.get(id);
    const guard = new Set<string>([id]);
    while (cur?.parentId) {
      const pid = String(cur.parentId);
      if (guard.has(pid) || !nodeMap.has(pid)) break;
      guard.add(pid);
      depth += 1;
      cur = nodeMap.get(pid);
    }
    return depth;
  };

  const roots: (RouteItem & { children: RouteItem[] })[] = [];
  for (const node of nodeMap.values()) {
    const pid = node.parentId ? String(node.parentId) : null;
    const depth = getDepth(String(node.id));
    if (pid && pid !== String(node.id) && nodeMap.has(pid) && depth <= maxDepth) {
      nodeMap.get(pid)!.children.push(node);
    } else if (depth <= maxDepth) {
      roots.push(node);
    }
  }

  const sortAndClean = (list: (RouteItem & { children: RouteItem[] })[]): RouteItem[] =>
    list
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((node) => {
        if (node.children.length === 0) {
          const { children: _empty, ...rest } = node;
          return rest;
        }
        return {
          ...node,
          children: sortAndClean(node.children as (RouteItem & { children: RouteItem[] })[])
        };
      });

  return sortAndClean(roots);
}

/**
 * 提取所有需要注册到 React Router 的实际页面路由节点（跳过纯目录分组与按钮权限节点）
 */
export function flattenPageRoutes(routes: RouteItem[]): RouteItem[] {
  const result: RouteItem[] = [];
  const seen = new Set<string>();

  const walk = (list: RouteItem[]) => {
    for (const item of list) {
      const id = String(item.id);
      const isPage =
        item.nodeType !== 'directory' &&
        item.nodeType !== 'button' &&
        String(item.component) !== 'Directory';

      if (isPage && !seen.has(id)) {
        seen.add(id);
        result.push(item);
      }
      if (item.children?.length) {
        walk(item.children);
      }
    }
  };

  walk(routes);
  return result;
}

/**
 * 计算每个节点所处层级深度（顶级为 1）
 */
export function calcNodeDepthMap(flatRoutes: RouteItem[]): Map<string, number> {
  const parentById = new Map<string, string | null>();
  for (const r of flatRoutes) {
    parentById.set(String(r.id), r.parentId ? String(r.parentId) : null);
  }

  const depthMap = new Map<string, number>();
  for (const id of parentById.keys()) {
    let depth = 1;
    let cursor = parentById.get(id) || null;
    const visited = new Set<string>([id]);
    while (cursor && parentById.has(cursor) && !visited.has(cursor)) {
      visited.add(cursor);
      depth += 1;
      cursor = parentById.get(cursor) || null;
    }
    depthMap.set(id, depth);
  }
  return depthMap;
}

/**
 * 收集某节点的所有子孙节点 ID，并计算其自身子树高度（叶子为 1）
 */
export function analyzeSubtree(
  flatRoutes: RouteItem[],
  rootId?: string | null
): { descendants: Set<string>; subtreeHeight: number } {
  if (!rootId) return { descendants: new Set(), subtreeHeight: 1 };

  const childrenMap = new Map<string, string[]>();
  for (const r of flatRoutes) {
    if (r.parentId) {
      const pid = String(r.parentId);
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid)!.push(String(r.id));
    }
  }

  const descendants = new Set<string>();
  const calcHeight = (id: string, guard = new Set<string>()): number => {
    if (guard.has(id)) return 1;
    guard.add(id);
    const kids = childrenMap.get(id) || [];
    if (kids.length === 0) return 1;
    let maxChild = 0;
    for (const k of kids) {
      descendants.add(k);
      maxChild = Math.max(maxChild, calcHeight(k, new Set(guard)));
    }
    return 1 + maxChild;
  };

  const subtreeHeight = calcHeight(String(rootId));
  return { descendants, subtreeHeight };
}

export interface BreadcrumbTrailItem {
  key: string;
  title: string;
  path?: string;
  isLeaf: boolean;
}

/**
 * 根据扁平路由表与当前路径生成 1~3 级面包屑轨迹（自动前置后台「首页」节点）
 */
export function buildBreadcrumbTrail(
  flatRoutes: RouteItem[],
  pathname: string,
  homeRoute?: RouteItem | null
): BreadcrumbTrailItem[] {
  const byId = new Map<string, RouteItem>();
  for (const r of flatRoutes) {
    byId.set(String(r.id), r);
  }

  const normalizedPath = pathname.replace(/\/+$/, '');
  const current = flatRoutes.find((r) => `/admin/${r.path}` === normalizedPath);
  const resolvedHome =
    homeRoute ?? flatRoutes.find((r) => r.path === 'dashboard') ?? flatRoutes[0] ?? null;
  const homePath = resolvedHome ? `/admin/${resolvedHome.path}` : '/admin/dashboard';
  const homeTitle = resolvedHome?.meta?.title || '首页';

  if (!current) {
    return [{ key: homePath, title: homeTitle, path: homePath, isLeaf: true }];
  }

  const chain: RouteItem[] = [];
  let cursor: RouteItem | undefined = current;
  const guard = new Set<string>();
  while (cursor && !guard.has(String(cursor.id))) {
    guard.add(String(cursor.id));
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(String(cursor.parentId)) : undefined;
  }

  const trail: BreadcrumbTrailItem[] = [];
  const isHomeActive = `/admin/${current.path}` === homePath;
  if (!isHomeActive && chain[0]?.id !== resolvedHome?.id) {
    trail.push({
      key: `home:${homePath}`,
      title: homeTitle,
      path: homePath,
      isLeaf: false
    });
  }

  chain.forEach((node, idx) => {
    const isLeaf = idx === chain.length - 1;
    const isDir = node.nodeType === 'directory' || String(node.component) === 'Directory';
    trail.push({
      key: String(node.id),
      title: node.meta?.title || node.name,
      path: !isLeaf && !isDir ? `/admin/${node.path}` : undefined,
      isLeaf
    });
  });

  return trail;
}
