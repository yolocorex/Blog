/*
 * @Description: 全局实时消息通道 Hook（复用内存 AccessToken 建立 WS + 断线指数退避重连 + 30s HTTP 降级轮询）
 */
import { useEffect, useRef } from 'react';
import { notification as antdNotice } from 'antd';
import { config } from '@/config';
import api from '@/api';
import { getAccessToken } from '@/api/http';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearAuthSession } from '@/store/modules/user';
import {
  bumpRealtimeVersion,
  pushDmReadReceipt,
  pushIncomingDm,
  pushPublishedAnnouncement,
  resetNotificationState,
  setUnreadSummary,
  setWsConnected
} from '@/store/modules/notification';
import type { UnreadSummary } from '@/api/services/notification';
import type { DmMessageItem } from '@/api/services/dm';
import type { AnnouncementItem } from '@/api/services/announcement';

interface WsPayload {
  type: string;
  summary?: UnreadSummary;
  notification?: { title?: string; content?: string };
  message?: DmMessageItem | string;
  announcement?: AnnouncementItem;
  conversationId?: string;
  readerId?: string;
  readAt?: string;
}

export function useRealtimeNotifications(): void {
  const dispatch = useAppDispatch();
  const { userId, phase } = useAppSelector((state) => state.userInfo);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const attemptsRef = useRef(0);

  useEffect(() => {
    const cleanup = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      dispatch(setWsConnected(false));
    };

    if (!userId || phase !== 'authenticated') {
      cleanup();
      dispatch(resetNotificationState());
      return;
    }

    let disposed = false;

    const pullUnreadSummary = async () => {
      try {
        const res = await api.notificationApi.getUnreadSummary();
        if (!disposed && res.data) {
          dispatch(setUnreadSummary(res.data));
        }
      } catch {
        // 静默忽略，由下轮轮询或 WS 恢复
      }
    };

    void pullUnreadSummary();

    const connectWs = () => {
      if (disposed) return;
      const token = getAccessToken();
      if (!token) return;

      const wsBase = config.WEBSOCKET_URL || 'ws://localhost:8090';
      const url = `${wsBase}${wsBase.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        attemptsRef.current = 0;
        dispatch(setWsConnected(true));
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const data = JSON.parse(String(event.data)) as WsPayload;
          if (data.summary) {
            dispatch(setUnreadSummary(data.summary));
          }
          if (data.type === 'NEW_NOTIFICATION') {
            dispatch(bumpRealtimeVersion());
            if (data.notification?.title) {
              antdNotice.info({
                message: data.notification.title,
                description: data.notification.content || '',
                placement: 'bottomRight',
                duration: 4
              });
            }
          } else if (
            data.type === 'DM_MESSAGE' &&
            data.message &&
            typeof data.message === 'object'
          ) {
            dispatch(pushIncomingDm(data.message));
            antdNotice.info({
              message: `来自 ${data.message.sender?.username || '用户'} 的私信`,
              description: data.message.content.slice(0, 60),
              placement: 'bottomRight',
              duration: 4
            });
          } else if (data.type === 'DM_READ_RECEIPT' && data.conversationId && data.readerId) {
            dispatch(
              pushDmReadReceipt({
                conversationId: String(data.conversationId),
                readerId: String(data.readerId),
                readAt: data.readAt || new Date().toISOString()
              })
            );
          } else if (data.type === 'ANNOUNCEMENT_PUBLISHED' && data.announcement) {
            dispatch(pushPublishedAnnouncement(data.announcement));
          } else if (data.type === 'LOGOUT') {
            clearAuthSession(dispatch, { broadcast: false });
          }
        } catch {
          // 忽略非 JSON 帧
        }
      };

      ws.onclose = (ev) => {
        if (disposed) return;
        dispatch(setWsConnected(false));
        // 4001 或 1008 表示服务端明确拒绝或强制下线，不再重连
        if (ev.code === 4001 || ev.code === 1008) return;
        const delay = Math.min(30000, 1500 * 2 ** attemptsRef.current);
        attemptsRef.current += 1;
        reconnectTimerRef.current = setTimeout(connectWs, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    // 断线兜底轮询（仅在页面可见且 WS 未连接时发起 HTTP 拉取，避免后台标签空耗 QPS）
    pollTimerRef.current = setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)
      ) {
        void pullUnreadSummary();
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN)
      ) {
        void pullUnreadSummary();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cleanup();
    };
  }, [dispatch, userId, phase]);
}
