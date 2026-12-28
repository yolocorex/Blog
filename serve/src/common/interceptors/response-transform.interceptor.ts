/**
 * @fileoverview 全局成功响应信封转换拦截器（ResponseTransformInterceptor）
 * @description
 *   将 Controller 方法返回的纯业务数据自动包装为统一信封：
 *   `{ code: '200', data, message, requestId, timestamp }`
 *   支持通过 `@ResponseMessage('...')` 自定义提示语，或通过 `@SkipEnvelope()` 为二进制文件下载跳过包装。
 */
import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { RESPONSE_MESSAGE_KEY, SKIP_ENVELOPE_KEY } from '../constants/metadata.constants';
import type { ApiSuccessEnvelope, AuthenticatedRequest } from '../types';

@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skipEnvelope = this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    if (skipEnvelope) {
      return next.handle();
    }

    const message =
      this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
        context.getHandler(),
        context.getClass()
      ]) || '操作成功';

    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const res = http.getResponse<Response>();

    return next.handle().pipe(
      map((payload: unknown): ApiSuccessEnvelope<unknown> => {
        // NestJS @Post 默认返回 201，为与前端既有 RESTful 200 契约严格一致，统一标准化为 200
        if (res.statusCode === 201) {
          res.status(200);
        }

        // 若特殊控制器需要动态返回 { __customMessage, data }，允许覆盖静态装饰器文案
        if (
          typeof payload === 'object' &&
          payload !== null &&
          '__DynamicMessage' in payload &&
          'data' in payload
        ) {
          const wrapped = payload as { __DynamicMessage: string; data: unknown };
          return {
            code: '200',
            data: wrapped.data ?? null,
            message: wrapped.__DynamicMessage || message,
            requestId: req.requestId || '',
            timestamp: Date.now()
          };
        }

        return {
          code: '200',
          data: payload === undefined ? null : payload,
          message,
          requestId: req.requestId || '',
          timestamp: Date.now()
        };
      })
    );
  }
}

/**
 * 辅助构造动态成功提示语载荷（例如评论置顶/取消置顶根据布尔入参返回不同提示文案）
 */
export function withDynamicMessage<T>(
  data: T,
  dynamicMessage: string
): {
  __DynamicMessage: string;
  data: T;
} {
  return { __DynamicMessage: dynamicMessage, data };
}
