/*
 * @Description: 前端统一日志封装（开发环境输出 debug/info，生产环境仅保留 warn/error，收敛全局 console 调用）
 */

const isDev = import.meta.env.DEV;

/* eslint-disable no-console */
export const logger = {
  debug: (...args: unknown[]): void => {
    if (isDev) console.debug(...args);
  },
  info: (...args: unknown[]): void => {
    if (isDev) console.info(...args);
  },
  warn: (...args: unknown[]): void => {
    console.warn(...args);
  },
  error: (...args: unknown[]): void => {
    console.error(...args);
  }
};
/* eslint-enable no-console */
