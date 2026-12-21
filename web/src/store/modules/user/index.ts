import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { type UserState } from './types';
import type { AppDispatch } from '@/store';
import { setNavigation } from '../navigation';
import { setThemeAccent } from '../theme';
import api from '@/api';
import { clearAccessToken, cacheRequest, cancelRequest } from '@/api/http';
import { broadcastAuthLogout } from '@/utils/authBroadcast';
import { clearStoredAdminTabs } from '@/layout/admin/adminTabsUtils';

const initialState: UserState = {
  userId: null, // 用户 ID
  avatar: '', // 用户头像
  username: '', // 用户名
  roleId: '4',
  roleCode: 'guest',
  roleName: '游客',
  role: 4, // 默认游客等级，避免未登录闪烁管理员态
  permissions: [],
  email: '', // 用户邮箱
  bio: '',
  githubUrl: '',
  giteeUrl: '',
  banned: false, // 用户是否被禁言
  bannedUntil: null,
  banReason: null,
  articleCount: 0,
  totalViews: 0,
  followerCount: 0,
  followingCount: 0,
  createdAt: '', // 用户注册时间
  phase: 'initializing'
};

/**
 * @description: 用户信息
 * @return {*}
 */
const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    // 更新用户信息
    setUser(state, action: PayloadAction<UserState>) {
      Object.assign(state, action.payload);
    },
    // 重置用户信息
    resetUser() {
      return initialState;
    },
    // 修改当前身份阶段重新初始化获取用户信息和权限路由
    setPhase(state, action: PayloadAction<{ phase: UserState['phase'] }>) {
      Object.assign(state, action.payload);
    },
    // 修改用户信息
    updateUser(state, action: PayloadAction<Partial<UserState>>) {
      Object.assign(state, { ...state, ...action.payload });
    }
  }
});

const fetchAppInit = () => {
  return async (dispatch: AppDispatch) => {
    const res = await api.userApi.getAppInitData();
    const { user, routes, siteConfig } = res.data;
    if (siteConfig?.themeAccent) {
      dispatch(setThemeAccent(siteConfig.themeAccent));
    }
    // 更新用户信息
    if (user) {
      lastClearAt = 0;
      dispatch(setUser({ ...user, phase: 'authenticated' }));
    } else {
      dispatch(setUser({ ...initialState, phase: 'guest' }));
    }

    // 分类重新排序把其他分类排到最后
    const categoryList = routes.filter((route) => route.meta.type === 'category');
    const categoryRoutes = [];
    let otherItem = null;
    for (const item of categoryList) {
      if (item.name === 'other') {
        otherItem = item;
      } else {
        categoryRoutes.push(item);
      }
    }
    if (otherItem) categoryRoutes.push(otherItem);

    // 前台系统header导航栏菜单
    const headerRoutes = routes.filter((route) => route.meta.type === 'header');
    // 后台系统菜单导航菜单
    const adminRoutes = routes.filter((route) => route.meta.type === 'admin');

    // 更新前端页面结构/导航信息
    dispatch(setNavigation({ routes, categoryRoutes, headerRoutes, adminRoutes }));

    return res.data;
  };
};

/** 最近一次执行会话清理的时间戳，用于合并主动登出接口与 WS LOGOUT 推送的并发双触发 */
let lastClearAt = 0;

/**
 * 统一清理前端内存鉴权态、HTTP 缓存与在途请求，并可选广播通知其他标签页同步登出
 *
 * @param dispatch Redux dispatch 实例
 * @param options 清理选项
 */
const clearAuthSession = (dispatch: AppDispatch, options: { broadcast?: boolean } = {}) => {
  const now = Date.now();
  const isDuplicateBurst = now - lastClearAt < 1000;
  lastClearAt = now;

  clearAccessToken();
  clearStoredAdminTabs();
  cacheRequest.clearAllCache();

  if (options.broadcast) {
    broadcastAuthLogout('manualLogout');
  }

  // 短时间内重复触发（如主动 logout 返回与服务端 WS LOGOUT 帧几乎同时到达）时，
  // 不再二次 cancelAllRequests，避免误杀刚发出的 /app/init 游客路由初始化请求
  if (isDuplicateBurst) {
    return;
  }

  cancelRequest.cancelAllRequests();
  dispatch(resetUser());
};

export const { setUser, resetUser, setPhase, updateUser } = userSlice.actions;
export { fetchAppInit, clearAuthSession };
export default userSlice.reducer;
