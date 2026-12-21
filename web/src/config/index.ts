const parsedTimeout = Number(import.meta.env.VITE_API_TIMEOUT);
const appEnv = import.meta.env.VITE_APP_ENV || import.meta.env.MODE;

export const config = {
  APP_ENV: appEnv,
  IS_DEV: appEnv === 'dev',
  IS_TEST: appEnv === 'test',
  IS_PRE: appEnv === 'pre',
  IS_PROD: appEnv === 'pro',
  APP_TITLE: import.meta.env.VITE_APP_TITLE || '弗弥社区 - 技术创作与交流平台',
  APP_VERSION: import.meta.env.__APP_VERSION__ || '0.0.0',
  CLIENT_SYSTEM_NAME: import.meta.env.VITE_CLIENT_SYSTEM_NAME || '弗弥社区',
  ADMIN_SYSTEM_NAME: import.meta.env.VITE_ADMIN_SYSTEM_NAME || '弗弥社区 · 管理台',
  GITHUB_URL: 'https://github.com/LemonSeven-07',
  GITEE_URL: 'https://gitee.com/LemonSeven_07',
  AXIOS_BASE_URL: import.meta.env.VITE_API_BASE_URL || '/yolo/api/v1',
  AXIOS_TIMEOUT: Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 5000,
  WEBSOCKET_URL: import.meta.env.VITE_WS_URL || 'ws://localhost:8090',
  SIGNATURE: '生活本身就是一种无法逃避的孤独。',
  AUTHOR: 'yolo'
};
