/*
 * @Description: 基于 pino 的结构化日志工具（自动脱敏密码/Token/Cookie 等敏感字段）
 */
const pino = require('pino');

const isDev = process.env.NODE_ENV !== 'production';

const logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
  base: {
    service: 'yolo-blog-serve',
    env: process.env.NODE_ENV || 'development'
  },
  // 严禁在日志中明文打印认证凭据、密码或第三方密钥
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.oldPassword',
      '*.newPassword',
      '*.token',
      '*.accessToken',
      '*.refreshToken',
      '*.GITHUB_TOKEN',
      '*.USER_EMAIL_PASS'
    ],
    censor: '[REDACTED]'
  },
  timestamp: pino.stdTimeFunctions.isoTime
});

module.exports = logger;
