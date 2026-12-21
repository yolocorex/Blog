/*
 * @Description: 后台企业级多页签（Multi-Tabs）纯状态操作引擎（支持固定首签保护、左/右/其他/全部关闭与拖拽重排）
 */

export interface AdminTabItem {
  /** 完整后台路由路径，如 /admin/dashboard */
  key: string;
  /** 相对子路径，如 dashboard */
  path: string;
  /** 页签展示标题 */
  title: string;
  /** 图标名称 */
  icon?: string;
  /** 是否固定常驻首签（不可关闭、不可拖离固定区） */
  affix?: boolean;
}

export const ADMIN_TABS_STORAGE_KEY = 'yolo_admin_tabs_v1';

/**
 * 确保目标页签已打开（已存在则同步最新标题/图标，不存在则追加到末尾）
 */
export function ensureTabOpened(tabs: AdminTabItem[], nextTab: AdminTabItem): AdminTabItem[] {
  const idx = tabs.findIndex((t) => t.key === nextTab.key);
  if (idx >= 0) {
    const existing = tabs[idx]!;
    if (existing.title === nextTab.title && existing.icon === nextTab.icon) return tabs;
    const copy = tabs.slice();
    copy[idx] = { ...existing, title: nextTab.title, icon: nextTab.icon };
    return copy;
  }
  return [...tabs, nextTab];
}

/**
 * 关闭单个页签（固定页签忽略；若关闭的是当前激活页签则就近切换到右侧或左侧相邻页签）
 */
export function closeTab(
  tabs: AdminTabItem[],
  targetKey: string,
  activeKey: string
): { tabs: AdminTabItem[]; nextActiveKey: string } {
  const idx = tabs.findIndex((t) => t.key === targetKey);
  if (idx < 0 || tabs[idx]?.affix) {
    return { tabs, nextActiveKey: activeKey };
  }

  const nextTabs = tabs.filter((t) => t.key !== targetKey);
  if (nextTabs.length === 0) {
    return { tabs, nextActiveKey: activeKey };
  }

  if (activeKey !== targetKey) {
    return { tabs: nextTabs, nextActiveKey: activeKey };
  }

  const fallback = nextTabs[idx] ?? nextTabs[idx - 1] ?? nextTabs[0]!;
  return { tabs: nextTabs, nextActiveKey: fallback.key };
}

/**
 * 关闭除目标页签与固定页签以外的所有其他页签
 */
export function closeOtherTabs(
  tabs: AdminTabItem[],
  keepKey: string
): { tabs: AdminTabItem[]; nextActiveKey: string } {
  const nextTabs = tabs.filter((t) => t.affix || t.key === keepKey);
  return {
    tabs: nextTabs,
    nextActiveKey: nextTabs.some((t) => t.key === keepKey) ? keepKey : (nextTabs[0]?.key ?? keepKey)
  };
}

/**
 * 关闭目标页签左侧的可关闭页签（保留所有 affix 固定签）
 */
export function closeLeftTabs(
  tabs: AdminTabItem[],
  targetKey: string,
  activeKey: string
): { tabs: AdminTabItem[]; nextActiveKey: string } {
  const idx = tabs.findIndex((t) => t.key === targetKey);
  if (idx <= 0) return { tabs, nextActiveKey: activeKey };

  const nextTabs = tabs.filter((t, i) => t.affix || i >= idx);
  const stillHasActive = nextTabs.some((t) => t.key === activeKey);
  return {
    tabs: nextTabs,
    nextActiveKey: stillHasActive ? activeKey : targetKey
  };
}

/**
 * 关闭目标页签右侧的可关闭页签（保留所有 affix 固定签）
 */
export function closeRightTabs(
  tabs: AdminTabItem[],
  targetKey: string,
  activeKey: string
): { tabs: AdminTabItem[]; nextActiveKey: string } {
  const idx = tabs.findIndex((t) => t.key === targetKey);
  if (idx < 0 || idx >= tabs.length - 1) return { tabs, nextActiveKey: activeKey };

  const nextTabs = tabs.filter((t, i) => t.affix || i <= idx);
  const stillHasActive = nextTabs.some((t) => t.key === activeKey);
  return {
    tabs: nextTabs,
    nextActiveKey: stillHasActive ? activeKey : targetKey
  };
}

/**
 * 关闭全部可关闭页签（仅保留固定首签，若无固定签则保留第一项兜底）
 */
export function closeAllTabs(tabs: AdminTabItem[]): {
  tabs: AdminTabItem[];
  nextActiveKey: string;
} {
  const affixTabs = tabs.filter((t) => t.affix);
  const nextTabs = affixTabs.length > 0 ? affixTabs : tabs.slice(0, 1);
  return {
    tabs: nextTabs,
    nextActiveKey: nextTabs[0]?.key ?? '/admin/dashboard'
  };
}

/**
 * 拖拽调整页签顺序（固定 affix 页签始终锁定在最前，不允许非固定签拖到 affix 之前）
 */
export function reorderTabs(tabs: AdminTabItem[], fromKey: string, toKey: string): AdminTabItem[] {
  if (fromKey === toKey) return tabs;
  const fromIdx = tabs.findIndex((t) => t.key === fromKey);
  const toIdx = tabs.findIndex((t) => t.key === toKey);
  if (fromIdx < 0 || toIdx < 0) return tabs;

  const moving = tabs[fromIdx]!;
  if (moving.affix) return tabs;

  // 计算第一个非固定页签的起始下标，保护固定首页不被挤走
  const firstMovableIdx = tabs.findIndex((t) => !t.affix);
  const clampedTargetIdx = firstMovableIdx >= 0 ? Math.max(toIdx, firstMovableIdx) : toIdx;
  if (clampedTargetIdx === fromIdx) return tabs;

  const next = tabs.slice();
  next.splice(fromIdx, 1);
  next.splice(clampedTargetIdx, 0, moving);
  return next;
}

/**
 * 安全清除后台页签缓存（登出时调用）
 */
export function clearStoredAdminTabs(): void {
  try {
    sessionStorage.removeItem(ADMIN_TABS_STORAGE_KEY);
  } catch {
    // 隐私模式忽略
  }
}
