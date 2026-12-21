/*
 * @Description: 应用根容器（静默 Refresh 会话恢复、动态路由装载、初始化失败重试兜底、跨页签登出同步与单点主题同步）
 */

import { useState, useEffect, useCallback, useRef, useMemo, memo } from 'react';
import axios from 'axios';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { ConfigProvider, Spin, Result, Button, message } from 'antd';
import locale from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { createBaseRoutes, transformRoutes } from '@/router';
import { fetchAppInit, clearAuthSession } from '@/store/modules/user';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hasAccessToken, refreshAccessToken } from '@/api/http';
import { subscribeAuthLogout } from '@/utils/authBroadcast';
import { useThemeSync } from '@/hooks/useTheme';
import { useRealtimeNotifications } from '@/hooks/useRealtimeNotifications';
import { getAntdThemeConfig } from '@/theme';

dayjs.locale('zh-cn');

const RouterContainer = () => {
  // 单点同步系统主题偏好与 html[data-theme]，避免多组件重复注册监听
  useThemeSync();
  // 登录后建立全局实时通知/私聊/公告 WebSocket 通道（断线自动降级 HTTP 轮询）
  useRealtimeNotifications();

  const [router, setRouter] = useState(() => createBrowserRouter(createBaseRoutes()));
  const { phase } = useAppSelector((state) => state.userInfo);
  const { globalLoading } = useAppSelector((state) => state.loading);
  const { resolvedTheme, accent } = useAppSelector((state) => state.theme);
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const coldBootAttemptedRef = useRef(false);
  const initSeqRef = useRef(0);
  const cancelRetryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dispatch = useAppDispatch();

  // 接入独立主题模块的 Antd 5 令牌桥接配置（算法 + 表面/品牌色与全站 CSS 变量像素级对齐）
  const antdTheme = useMemo(
    () => getAntdThemeConfig(resolvedTheme, accent),
    [resolvedTheme, accent]
  );

  /**
   * 执行应用初始化：首次冷启动且内存无 Token 时先尝试静默刷新恢复登录态，再拉取动态路由
   */
  const initializeApp = useCallback(async () => {
    const seq = ++initSeqRef.current;
    setInitError(null);
    try {
      if (!coldBootAttemptedRef.current) {
        coldBootAttemptedRef.current = true;
        if (!hasAccessToken()) {
          // 页面刷新后内存 AccessToken 为空，尝试凭 HttpOnly Cookie 无感恢复会话（游客态静默忽略）
          await refreshAccessToken();
        }
      }

      const res = await dispatch(fetchAppInit());
      if (seq !== initSeqRef.current) return;
      cancelRetryCountRef.current = 0;
      setRouter(createBrowserRouter(transformRoutes(res.routes)));
      setLoading(false);
    } catch (err) {
      if (seq !== initSeqRef.current) return;
      const errObj = err as {
        canceled?: boolean;
        code?: string;
        name?: string;
        message?: string;
      } | null;
      if (
        axios.isCancel(err) ||
        errObj?.canceled === true ||
        errObj?.code === 'ERR_CANCELED' ||
        errObj?.name === 'CanceledError' ||
        errObj?.message === 'canceled'
      ) {
        // http 响应拦截器会将被中止请求转为 { canceled: true }；
        // 若当前仍为最新初始化序号却意外被取消，延迟微重试以避免停留在 initializing 态
        if (cancelRetryCountRef.current < 2) {
          cancelRetryCountRef.current += 1;
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (seq === initSeqRef.current) {
              void initializeApp();
            }
          }, 80);
        }
        return;
      }
      const errorMsg = err instanceof Error ? err.message : '服务暂不可用，请检查网络或稍后重试';
      setInitError(errorMsg);
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    if (phase !== 'initializing') return;
    initializeApp();
  }, [phase, initializeApp]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

  // 监听跨标签页登出广播，保持多页签会话态一致
  useEffect(() => {
    return subscribeAuthLogout(() => {
      clearAuthSession(dispatch, { broadcast: false });
    });
  }, [dispatch]);

  // 展示 401 重定向前暂存的全局提示消息
  useEffect(() => {
    try {
      const msg = sessionStorage.getItem('GLOBAL_MESSAGE');
      if (msg) {
        message.error(msg);
        sessionStorage.removeItem('GLOBAL_MESSAGE');
      }
    } catch {
      // 隐私模式降级忽略
    }
  }, []);

  if (loading) {
    return (
      <ConfigProvider locale={locale} theme={antdTheme}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh'
          }}
        >
          <Spin size="large" tip="正在加载应用..." />
        </div>
      </ConfigProvider>
    );
  }

  if (initError) {
    return (
      <ConfigProvider locale={locale} theme={antdTheme}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            padding: '1rem'
          }}
        >
          <Result
            status="error"
            title="应用初始化失败"
            subTitle={initError}
            extra={
              <Button
                type="primary"
                onClick={() => {
                  setLoading(true);
                  coldBootAttemptedRef.current = false;
                  initializeApp();
                }}
              >
                重新加载
              </Button>
            }
          />
        </div>
      </ConfigProvider>
    );
  }

  return (
    <ConfigProvider locale={locale} theme={antdTheme}>
      <Spin spinning={globalLoading}>
        <RouterProvider router={router} />
      </Spin>
    </ConfigProvider>
  );
};

export default memo(RouterContainer);
