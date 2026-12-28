---
name: scaffold-page
description: 在前端 web/src/pages/ 下新建前台阅读页或后台管理 CRUD 页面并接入动态路由与主题规范。
---

# 新建前端页面（scaffold-page）

## 1. 明确页面归属与路由登记

- 前台页面放 `web/src/pages/front/<PageName>/`；后台管理页放 `web/src/pages/admin/<PageName>/`（参考 `OperationLogs/` 成熟范式）。
- 推荐结构：
  - `index.tsx`（页面主体，遵循默认懒加载导出）
  - `index.module.scss`（CSS Modules，使用 `src/theme/styles/` 定义的 CSS 变量，严禁硬编码亮/暗色值）
  - `constants.ts`（可选：下拉选项、状态徽章映射等纯常量）
  - `components/`（可选：拆分详情抽屉、筛选弹窗等子组件）

## 2. 路由与菜单接入（动态路由闭环）

1. 在 `web/src/router/index.tsx` 的 `componentMap` 注册懒加载组件；
2. 若需类型扩展，更新相关路由/菜单类型声明（如 `common.d.ts`）；
3. 若为后台菜单页，确认图标在 `web/src/layout/admin/index.tsx` 的图标映射表中存在；
4. 若新增固定系统路由（非分类联动路由），同步维护 `sql/postgres/routes.sql`（幂等 `ON CONFLICT DO NOTHING` + 正确 `role` 等级与 `category_id`）及后端迁移脚本。

> 说明：当前 `transformRoutes` 已重构为**无副作用纯函数**，且 `fetchAppInit` 已具备异常兜底与重试逻辑；直接按纯映射方式扩展 `componentMap` 即可。

## 3. 后台 CRUD 页面推荐复用

- 列表查询与分页：优先复用 `useAdminTable` hook（处理分页、筛选、刷新与竞态取消）；
- 新增/编辑弹窗：优先复用 `useCrudModal` hook；
- 日期/敏感字段展示：详情抽屉内保留脱敏快照展示，所有实体 ID 统一按 `string`（`EntityId`）处理；
- 暗色主题联动：使用 `useAppSelector((state) => state.theme)`（注意 slice 内部 `name: 'config'`，挂载键为 `state.theme`），确保图表/编辑器随 `resolvedTheme` 同步切换。

## 4. 自检与测试

- 为核心纯函数或关键交互补充 Vitest 用例（放在对应 `__tests__/` 或 `*.test.ts(x)`）；
- 在 `web/` 下运行 `npm run check && npm test && npm run build`，确认 0/0 门禁通过且未污染首屏预加载 chunk。
