/**
 * @fileoverview 全链路 Request-Id 注入、AsyncLocalStorage 绑定与访问耗时结构化日志拦截器
 */
import { randomUUID } from 'node:crypto';
import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, finalize } from 'rxjs';
import { AppLoggerService, requestTraceStorage } from '../logger/app-logger.service';
import type { AuthenticatedRequest } from '../types';

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  constructor(private readonly logger: AppLoggerService) {}

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const res = http.getResponse<Response>();

    const incomingHeader = req.header('X-Request-Id');
    const requestId =
      incomingHeader && SAFE_REQUEST_ID_REGEX.test(incomingHeader) ? incomingHeader : randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = Date.now();
    const reqPath = req.path || req.url;
    const isHealthProbe = reqPath === '/health' || reqPath === '/ready';

    return new Observable((subscriber) => {
      // 在 AsyncLocalStorage 上下文中运行整个下游 Guard / Pipe / Controller / Service 链路
      requestTraceStorage.run({ requestId }, () => {
        const sub = next
          .handle()
          .pipe(
            finalize(() => {
              const durationMs = Date.now() - startedAt;
              const status = res.statusCode;
              const logPayload = {
                requestId,
                method: req.method,
                path: reqPath,
                status,
                durationMs,
                ip: req.ip
              };
              if (isHealthProbe) {
                this.logger.debug(logPayload, 'health_probe');
              } else if (status >= 500) {
                this.logger.error(logPayload, 'http_request_error');
              } else {
                this.logger.info(logPayload, 'http_request');
              }
            })
          )
          .subscribe(subscriber);

        return () => sub.unsubscribe();
      });
    });
  }
}
