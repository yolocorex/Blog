/**
 * @fileoverview 基于 AsyncLocalStorage 的无侵入全链路请求追踪上下文 + Pino 脱敏日志服务
 * @description
 *   为什么采用 AsyncLocalStorage：
 *   高并发异步调用链中，无需将 `requestId` 层层透传进每一个 Service/Repository 方法参数，
 *   任何层调用 `AppLoggerService` 均自动挂载当前协程所属的 `requestId`，显著降低业务层耦合度。
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { Global, Injectable, Module, type LoggerService } from '@nestjs/common';
import pino, { type Logger as PinoInstance } from 'pino';

export interface RequestTraceStore {
  readonly requestId: string;
}

export const requestTraceStorage = new AsyncLocalStorage<RequestTraceStore>();

/**
 * 获取当前异步调用链绑定的 requestId（非请求上下文如定时任务/启动期返回空字符串）
 */
export function getCurrentRequestId(): string {
  return requestTraceStorage.getStore()?.requestId || '';
}

const isDev = process.env.NODE_ENV !== 'production';

/**
 * 底层 Pino 单例（内置敏感凭据自动脱敏路径，严禁明文输出密码、Token、Cookie 与第三方密钥）
 */
export const rootPinoLogger: PinoInstance = pino({
  level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
  base: {
    service: 'yolo-blog-serve',
    env: process.env.NODE_ENV || 'development'
  },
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
      '*.PG_PASSWORD',
      '*.REDIS_PASSWORD',
      '*.GITHUB_TOKEN',
      '*.USER_EMAIL_PASS'
    ],
    censor: '[REDACTED]'
  },
  timestamp: pino.stdTimeFunctions.isoTime
});

@Injectable()
export class AppLoggerService implements LoggerService {
  private withTrace(bindings: Record<string, unknown> = {}): Record<string, unknown> {
    const requestId = getCurrentRequestId();
    if (requestId && !bindings.requestId) {
      return { requestId, ...bindings };
    }
    return bindings;
  }

  /** 结构化 info 日志（兼容 NestJS LoggerService 与业务键值对日志） */
  public info(bindingsOrMsg: Record<string, unknown> | string, message?: string): void {
    if (typeof bindingsOrMsg === 'string') {
      rootPinoLogger.info(this.withTrace(message ? { context: message } : {}), bindingsOrMsg);
      return;
    }
    rootPinoLogger.info(this.withTrace(bindingsOrMsg), message);
  }

  /** NestJS LoggerService 标准接口适配 */
  public log(message: unknown, context?: string): void {
    rootPinoLogger.info(this.withTrace(context ? { context } : {}), String(message));
  }

  /** 结构化 warn 日志 */
  public warn(bindingsOrMsg: Record<string, unknown> | string, message?: string): void {
    if (typeof bindingsOrMsg === 'string') {
      rootPinoLogger.warn(this.withTrace(message ? { context: message } : {}), bindingsOrMsg);
      return;
    }
    rootPinoLogger.warn(this.withTrace(bindingsOrMsg), message);
  }

  /** 结构化 error 日志 */
  public error(
    bindingsOrMsg: Record<string, unknown> | string,
    traceOrMessage?: string,
    context?: string
  ): void {
    if (typeof bindingsOrMsg === 'string') {
      rootPinoLogger.error(
        this.withTrace({
          ...(traceOrMessage ? { stack: traceOrMessage } : {}),
          ...(context ? { context } : {})
        }),
        bindingsOrMsg
      );
      return;
    }
    rootPinoLogger.error(this.withTrace(bindingsOrMsg), traceOrMessage);
  }

  /** 结构化 debug 日志 */
  public debug(bindingsOrMsg: Record<string, unknown> | string, message?: string): void {
    if (typeof bindingsOrMsg === 'string') {
      rootPinoLogger.debug(this.withTrace(message ? { context: message } : {}), bindingsOrMsg);
      return;
    }
    rootPinoLogger.debug(this.withTrace(bindingsOrMsg), message);
  }

  /** 结构化 fatal 致命错误日志 */
  public fatal(bindingsOrMsg: Record<string, unknown> | string, message?: string): void {
    if (typeof bindingsOrMsg === 'string') {
      rootPinoLogger.fatal(this.withTrace(message ? { context: message } : {}), bindingsOrMsg);
      return;
    }
    rootPinoLogger.fatal(this.withTrace(bindingsOrMsg), message);
  }
}

@Global()
@Module({
  providers: [AppLoggerService],
  exports: [AppLoggerService]
})
export class LoggerModule {}
