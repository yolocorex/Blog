/*
 * @Description: 并发 401 单飞刷新（Single-Flight）模块，独立 axios 实例避免与主拦截器循环递归
 */

import axios from 'axios';
import { config } from '@/config';
import { setAccessToken, clearAccessToken } from './tokenStore';
import type { CommonResponse } from './types';

interface RefreshResponseData {
  accessToken: string;
}

/** 独立刷新客户端：绕过主 httpInstance 拦截器，强制携带 HttpOnly Cookie */
const refreshClient = axios.create({
  baseURL: config.AXIOS_BASE_URL,
  timeout: config.AXIOS_TIMEOUT,
  withCredentials: true
});

/** 单飞锁：并发 401 请求共享同一个刷新 Promise，杜绝触发 Refresh Token 重放告警 */
let inFlightRefreshPromise: Promise<string | null> | null = null;

/**
 * 通过 HttpOnly RefreshToken Cookie 执行单飞轮换刷新，并自动更新内存 AccessToken
 *
 * @returns 刷新成功返回新 AccessToken，失败返回 null 并清空内存 Token
 */
export function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = refreshClient
    .post<CommonResponse<RefreshResponseData>>('/auth/refresh')
    .then((res) => {
      if (res.data?.code === '200' && res.data.data?.accessToken) {
        setAccessToken(res.data.data.accessToken);
        return res.data.data.accessToken;
      }
      clearAccessToken();
      return null;
    })
    .catch(() => {
      clearAccessToken();
      return null;
    })
    .finally(() => {
      inFlightRefreshPromise = null;
    });

  return inFlightRefreshPromise;
}
