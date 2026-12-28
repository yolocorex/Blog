/**
 * @fileoverview 企业级 NestJS 后端服务启动入口（main.ts）
 * @description
 *   启动与高可用生命周期编排：
 *   1. **Fail-Fast 环境与存储探活**：环境变量缺失、PostgreSQL 16 或 Redis 不可达时在启动期立即终止，杜绝带病上线；
 *   2. **契约零破坏挂载**：全局业务前缀 `/api/v1`，显式排除根级健康探针 `/health` 与 `/ready`；
 *   3. **安全基线**：信任反向代理真实客户端 IP、注入 HTTP 安全防御响应头、2MB JSON 请求体防 DoS 限制、
 *      全局 `ValidationPipe` 白名单剥离未知参数（防 Mass Assignment）；
 *   4. **平滑优雅停机（Graceful Shutdown）**：捕获 `SIGINT` / `SIGTERM` 及未捕获致命异常，按顺序关闭 HTTP 新连接、
 *      WebSocket 网关及心跳定时器、PostgreSQL 连接池与 Redis 客户端（带 10 秒超时强退兜底）。
 */
import 'reflect-metadata';
import type { Server as HttpServer } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { AppLoggerService, rootPinoLogger } from './common/logger/app-logger.service';
import { securityHeadersMiddleware } from './common/middleware/security-headers.middleware';
import { createAppValidationPipe } from './common/pipes/validation.pipe';
import { resolveTrustProxySetting, validateEnv } from './config/env.validation';
import { RealtimeGatewayService } from './realtime/realtime.module';

async function bootstrap(): Promise<void> {
  // 0. 启动前前置强校验环境变量
  validateEnv();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true
  });

  const logger = app.get(AppLoggerService);
  app.useLogger(logger);

  // 1. 默认仅信任单层反向代理跳数（可通过 TRUST_PROXY 调整），阻断客户端伪造多层 X-Forwarded-For 绕过 IP 限流与防暴破
  app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY));
  app.disable('x-powered-by');

  // 2. 全局安全响应头、Cookie 解析（读取 HttpOnly refresh_token）与请求体大小上限防护
  app.use(securityHeadersMiddleware);
  app.use(cookieParser());
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));

  // 3. 全局强类型 DTO 白名单校验管道与统一 /api/v1 前缀（根路径保留 /health 与 /ready）
  app.useGlobalPipes(createAppValidationPipe());
  app.setGlobalPrefix('api/v1', {
    exclude: ['health', 'ready']
  });

  // 4. 开启 NestJS 生命周期销毁钩子（OnApplicationShutdown），托管释放 WS / PostgreSQL / Redis 连接
  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 8090;
  await app.listen(port);

  // 5. 在底层 HTTP Server 就绪后挂载原生 ws 实时通信网关
  const httpServer = app.getHttpServer() as HttpServer;
  const realtimeGateway = app.get(RealtimeGatewayService);
  await realtimeGateway.attachToHttpServer(httpServer);

  logger.info(
    { port, env: process.env.NODE_ENV || 'development' },
    `NestJS + PostgreSQL enterprise server is running on http://localhost:${port}`
  );

  let isShuttingDown = false;
  const gracefulShutdown = async (signal: string, exitCode = 0): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.warn({ signal }, '收到停机信号，开始优雅关闭 NestJS 服务...');
    const forceExitTimer = setTimeout(() => {
      rootPinoLogger.error('优雅停机超时（10s），强制退出进程');
      process.exit(1);
    }, 10000);
    forceExitTimer.unref?.();

    try {
      await app.close();
      clearTimeout(forceExitTimer);
      logger.info('HTTP / WebSocket / PostgreSQL / Redis 资源已全部优雅释放');
      process.exit(exitCode);
    } catch (err: unknown) {
      rootPinoLogger.error(
        { err: err instanceof Error ? err.message : String(err) },
        '优雅停机过程出现异常'
      );
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void gracefulShutdown('SIGINT', 0));
  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM', 0));
  process.on('unhandledRejection', (reason: unknown) => {
    logger.error(
      { reason: reason instanceof Error ? reason.message : String(reason) },
      '捕获未处理的 Promise Rejection'
    );
  });
  process.on('uncaughtException', (err: Error) => {
    rootPinoLogger.fatal(
      { err: { message: err.message, stack: err.stack } },
      '捕获未处理的同步致命异常'
    );
    void gracefulShutdown('uncaughtException', 1);
  });
}

bootstrap().catch((err: unknown) => {
  rootPinoLogger.fatal(
    {
      err:
        err instanceof Error ? { message: err.message, stack: err.stack } : { message: String(err) }
    },
    '服务启动失败，立即 Fail-Fast 退出'
  );
  process.exit(1);
});
