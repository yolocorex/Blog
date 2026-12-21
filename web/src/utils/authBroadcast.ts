/*
 * @Description: 基于 BroadcastChannel 的多标签页登录态同步工具（零 Storage 落盘实现跨页签登出联动）
 */

const AUTH_CHANNEL_NAME = 'yolo_blog_auth_channel';

interface AuthBroadcastMessage {
  type: 'LOGOUT';
  reason?: string;
  timestamp: number;
}

let sharedChannel: BroadcastChannel | null = null;

/**
 * 获取或惰性创建跨标签页通信通道（不兼容 BroadcastChannel 的旧环境安全降级为 null）
 *
 * @returns BroadcastChannel 实例或 null
 */
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
  }
  return sharedChannel;
}

/**
 * 向同源其他打开的标签页广播退出登录事件
 *
 * @param reason 触发退出的业务原因（可选，用于排查）
 */
export function broadcastAuthLogout(reason?: string): void {
  const channel = getChannel();
  if (!channel) return;

  const payload: AuthBroadcastMessage = {
    type: 'LOGOUT',
    reason,
    timestamp: Date.now()
  };
  channel.postMessage(payload);
}

/**
 * 订阅其他标签页发出的退出登录广播
 *
 * @param onLogout 收到退出广播时执行的回调
 * @returns 取消订阅清理函数
 */
export function subscribeAuthLogout(onLogout: (reason?: string) => void): () => void {
  const channel = getChannel();
  if (!channel) return () => {};

  const handler = (event: MessageEvent<AuthBroadcastMessage>) => {
    if (event.data?.type === 'LOGOUT') {
      onLogout(event.data.reason);
    }
  };

  channel.addEventListener('message', handler);
  return () => {
    channel.removeEventListener('message', handler);
  };
}
