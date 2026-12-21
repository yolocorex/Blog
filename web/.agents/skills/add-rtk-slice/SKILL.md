---
name: add-rtk-slice
description: 在前端 web/src/store/modules/ 下新增或修改 Redux Toolkit 状态切片并保持强类型与零 Storage 安全契约。
---

# 新增/维护 RTK 状态切片（add-rtk-slice）

## 1. 现有切片布局

`web/src/store/index.ts` 当前挂载 5 个切片：
- `loading`（全局请求加载态）
- `theme`（对应 `modules/theme/index.ts`，内部 `name: 'config'`，联动 `web/src/theme/` 三态持久化与跨标签同步）
- `userInfo`（当前登录用户信息与 `phase` 动态路由状态机）
- `navigation`（导航与菜单状态）
- `draft`（文章编辑草稿）

## 2. 新增切片步骤

1. 在 `web/src/store/modules/<domain>/` 下创建：
   - `types.ts`：定义 `State` 接口（实体 ID 一律使用 `EntityId = string`）。
   - `index.ts`：使用 `createSlice` 定义 reducer 与导出 actions/reducer，必要时补充简洁中文 JSDoc 注释。
2. 在 `web/src/store/index.ts` 的 `reducer` 对象中注册，并自动推导 `RootState` / `AppDispatch`。
3. 业务组件中统一使用 `useAppSelector` / `useAppDispatch`（`web/src/store/hooks.ts`），避免裸用 `useSelector` 丢失类型推导。

## 3. 安全与持久化红线

- **严禁将 AccessToken、RefreshToken 或任何登录凭据写入 Redux 并持久化到 `localStorage` / `sessionStorage`**。Token 仅存 `web/src/api/http/tokenStore.ts` 闭包内存与 HttpOnly Cookie（`ADR-001`）。
- 若切片状态确需持久化（如主题偏好），应将存储与迁移逻辑收敛在独立模块（参照 `web/src/theme/storage.ts`），并考虑跨标签页 `storage` 事件同步。
- 避免将大型不可序列化对象（DOM 节点、Axios 实例、Promise）存入 Redux state。

## 4. 验证

- 为关键 reducer / 状态转移补充 Vitest 单元测试；
- 在 `web/` 下运行 `npm run check && npm test`。
