/*
 * @Description: 后台操作审计日志常量映射与日期桥接工具函数
 */

import type { OperationLogModule } from '@/api/services/operationLog/types';

/** 审计模块中文标签与徽章颜色映射 */
export const MODULE_META: Record<OperationLogModule, { label: string; color: string }> = {
  auth: { label: '认证安全', color: 'purple' },
  user: { label: '用户管理', color: 'blue' },
  article: { label: '文章管理', color: 'cyan' },
  category: { label: '分类管理', color: 'geekblue' },
  tag: { label: '标签管理', color: 'teal' },
  route: { label: '动态路由', color: 'gold' },
  upload: { label: '文件上传', color: 'lime' },
  audit: { label: '审计管理', color: 'magenta' }
};

/** 筛选表单模块下拉选项 */
export const MODULE_OPTIONS = (
  Object.entries(MODULE_META) as [OperationLogModule, { label: string; color: string }][]
).map(([value, meta]) => ({
  label: meta.label,
  value
}));

/** 筛选表单执行结果下拉选项 */
export const STATUS_OPTIONS = [
  { label: '成功', value: 1 },
  { label: '失败', value: 0 }
];

/** HTTP 请求方法颜色映射 */
export const HTTP_METHOD_COLOR: Record<string, string> = {
  GET: 'green',
  POST: 'blue',
  PUT: 'orange',
  PATCH: 'gold',
  DELETE: 'red'
};

/** 角色等级中文标签映射（数值越小权限越高） */
export const ROLE_META: Record<number, { label: string; color: string }> = {
  1: { label: '超级管理员', color: 'red' },
  2: { label: '普通管理员', color: 'blue' },
  3: { label: '普通用户', color: 'default' },
  4: { label: '游客', color: 'default' }
};

/** 归档清理推荐保留天数快捷选项 */
export const PRUNE_DAY_PRESETS = [30, 90, 180, 365] as const;

/**
 * 将 DynamicForm rangePicker 输出的 `YYYYMMDD` 转为后端要求的 `YYYY-MM-DD`
 */
export function formatYmdToIsoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}
