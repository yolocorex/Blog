/*
 * @Author: yolo
 * @Date: 2025-09-08 15:51:21
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:22:00
 * @FilePath: /Blog/web/src/api/http/index.ts
 * @Description: HTTP 客户端入口（内存 AccessToken 注入、并发 401 单飞刷新重放、304 放行与全局 Loading）
 */

import axios from 'axios';
import type { AxiosInstance, AxiosResponse, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { message } from 'antd';

import type { MyAxiosRequestConfig } from './types';
import { store } from '@/store';
import { startLoading, stopLoading } from '@/store/modules/loading';
import { resetUser } from '@/store/modules/user';
import { config } from '@/config';
import { broadcastAuthLogout } from '@/utils/authBroadcast';
import createService from './request';
import { getAccessToken, clearAccessToken } from './tokenStore';
import { refreshAccessToken } from './refresh';
import { cancelRequest } from './cancel';
import { cacheRequest } from './cache';

/** 创建共享 Axios 实例（放行 304 协商缓存，默认携带 HttpOnly Cookie） */
export const httpInstance: AxiosInstance = axios.create({
  baseURL: config.AXIOS_BASE_URL,
  timeout: config.AXIOS_TIMEOUT,
  withCredentials: true,
  validateStatus: (status) => (status >= 200 && status < 300) || status === 304
});

/** HTTP 状态码中文异常映射表 */
const httpExceptionCode: Record<number, string> = {
  400: '请求参数错误，请检查输入(400)',
  401: '用户未登录或登录状态失效，请重新登录(401)',
  403: '您没有权限访问该功能(403)',
  404: '请求的资源不存在(404)',
  405: '请求方法不被允许，请联系管理员(405)',
  408: '请求超时，请重试(408)',
  409: '数据冲突，请检查后重试(409)',
  413: '上传内容过大，请检查文件大小或参数(413)',
  422: '请求无法处理，请检查输入(422)',
  429: '操作过于频繁，请稍后再试(429)',
  500: '服务器开小差了，请稍后再试(500)',
  502: '网关异常，请稍后重试(502)',
  503: '服务暂时不可用，请稍后再试(503)',
  504: '请求超时，请稍后再试(504)',
  505: '请求协议不被支持，请联系管理员(505)'
};

/** 401 会话过期防抖锁，防止并发请求重复触发登出与弹窗 */
let isHandling401 = false;

/**
 * 统一清理失效会话并通知其他标签页同步退出
 *
 * @param msg 展示给用户的失效文案
 */
function handleSessionExpired(msg: string): void {
  if (isHandling401) return;
  isHandling401 = true;

  clearAccessToken();
  cacheRequest.clearAllCache();
  cancelRequest.cancelAllRequests();
  broadcastAuthLogout('sessionExpired');
  store.dispatch(resetUser());

  try {
    sessionStorage.setItem('GLOBAL_MESSAGE', msg);
  } catch {
    // 隐私模式降级忽略
  }

  window.location.replace('/');

  setTimeout(() => {
    isHandling401 = false;
  }, 3000);
}

// 请求拦截器：控制全局 Loading 并从内存 tokenStore 注入 Bearer AccessToken
httpInstance.interceptors.request.use(
  (
    reqConfig: InternalAxiosRequestConfig & MyAxiosRequestConfig
  ): InternalAxiosRequestConfig & MyAxiosRequestConfig => {
    if (!reqConfig.ignoreLoading) {
      store.dispatch(startLoading());
    }

    const token = getAccessToken();
    if (token) {
      reqConfig.headers['Authorization'] = `Bearer ${token}`;
    }
    return reqConfig;
  },
  (error: AxiosError): Promise<never> => {
    store.dispatch(stopLoading());
    return Promise.reject(error);
  }
);

// 响应拦截器：结束 Loading，拦截 401 执行单飞刷新与自动重放
httpInstance.interceptors.response.use(
  (
    response: AxiosResponse & { config: MyAxiosRequestConfig }
  ): AxiosResponse & { config: MyAxiosRequestConfig } => {
    if (!response.config.ignoreLoading) {
      store.dispatch(stopLoading());
    }
    return response;
  },
  async (error: unknown): Promise<unknown> => {
    const axiosError = error as AxiosError<{ message?: string }>;
    const originalConfig = axiosError?.config as
      | (InternalAxiosRequestConfig & MyAxiosRequestConfig)
      | undefined;

    if (originalConfig && !originalConfig.ignoreLoading) {
      store.dispatch(stopLoading());
    }

    // 主动取消的请求静默透传，不弹错误提示
    if (axios.isCancel(error)) {
      return Promise.reject({ canceled: true });
    }

    const status = axiosError.response?.status;

    // 401 统一进入单飞刷新与原请求重放闭环（认证类接口通过 skipAuthRefresh 跳过防递归）
    if (
      status === 401 &&
      originalConfig &&
      !originalConfig.skipAuthRefresh &&
      !originalConfig._retried
    ) {
      originalConfig._retried = true;
      const nextToken = await refreshAccessToken();

      if (nextToken) {
        originalConfig.headers = originalConfig.headers || {};
        originalConfig.headers['Authorization'] = `Bearer ${nextToken}`;
        return httpInstance.request(originalConfig);
      }

      const expiredMsg =
        axiosError.response?.data?.message || httpExceptionCode[401] || '登录状态已失效';
      handleSessionExpired(expiredMsg);
      return Promise.reject(axiosError);
    }

    if (status === 401) {
      // 已触发过刷新仍 401 或并发重复 401，不再落入 else 重复弹错
      if (!originalConfig?.skipAuthRefresh) {
        const expiredMsg =
          axiosError.response?.data?.message || httpExceptionCode[401] || '登录状态已失效';
        handleSessionExpired(expiredMsg);
      }
      return Promise.reject(axiosError);
    }

    if (status) {
      const serverMsg = axiosError.response?.data?.message;
      const tip = serverMsg || httpExceptionCode[status] || `请求错误(${status})`;
      message.error(tip);
    } else if (axiosError.code === 'ECONNABORTED' || axiosError.message?.includes('timeout')) {
      message.error('请求超时，请检查网络或稍后重试');
    } else {
      message.error(axiosError.message || '请求错误');
    }

    return Promise.reject(axiosError);
  }
);

export const http = {
  get: createService('get'),
  post: createService('post'),
  put: createService('put'),
  delete: createService('delete'),
  patch: createService('patch')
};

export * from './cancel';
export * from './cache';
export * from './tokenStore';
export * from './refresh';
export * from './useAutoCancelRequests';
