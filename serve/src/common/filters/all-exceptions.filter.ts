/**
 * @fileoverview 全局统一异常过滤器（AllExceptionsFilter）
 * @description
 *   严格执行 ADR-004 12 个正交错误码映射与生产堆栈防泄露红线：
 *   1. `AppError` -> 原样输出其正交 `code`、`status`、`message` 与 `data`；
 *   2. NestJS 内置 `HttpException` / Multer 上传体积超限 -> 映射至对应正交错误码（如 `40000` / `40400`）；
 *   3. PostgreSQL 唯一约束冲突（SQLSTATE `23505`）兜底映射为 `40900`；
 *   4. 未捕获运行时异常 -> 完整堆栈写入脱敏 `AppLoggerService.error`，对外仅返回 `500` + `50000` `'服务器内部错误'`。
 */
import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ErrorCode, ErrorMeta } from '../constants/err.type';
import { AppError, isAppError } from '../errors/app.error';
import { AppLoggerService } from '../logger/app-logger.service';
import type { AuthenticatedRequest } from '../types';
import { clearCacheFiles } from '../utils/file.util';

const VALID_HTTP_STATUSES = new Set([
  200, 201, 202, 204, 400, 401, 403, 404, 405, 408, 409, 413, 422, 429, 500, 502, 503, 504
]);

/**
 * 纯函数：根据业务异常对象解析标准 RESTful HTTP 状态码（供过滤器与单测共用）
 */
export function resolveHttpStatusFromError(err: { status?: number; code?: string }): number {
  if (typeof err.status === 'number' && VALID_HTTP_STATUSES.has(err.status)) {
    return err.status;
  }

  const code = String(err.code || '');
  const meta = (ErrorMeta as Record<string, { status: number } | undefined>)[code];
  if (meta?.status) return meta.status;

  if (/^(400|401|403|404|409|422|429|500|502|503)\d{2}$/.test(code)) {
    const prefix = Number(code.slice(0, 3));
    if (VALID_HTTP_STATUSES.has(prefix)) return prefix;
  }

  return 500;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  public catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<AuthenticatedRequest>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId || '';

    // 异常兜底清理本次请求可能已落盘的上传临时文件，防止磁盘泄漏
    if (req.uploadedFilepaths && req.uploadedFilepaths.length > 0) {
      clearCacheFiles(req.uploadedFilepaths, 1000);
    }

    const normalized = this.normalizeException(exception);

    if (!normalized) {
      // 未预期的底层异常（如 SQL 语法、空指针）：严禁向客户端暴露 err.message 以防泄露表结构
      this.logger.error(
        {
          requestId,
          path: req.originalUrl || req.url,
          method: req.method,
          err:
            exception instanceof Error
              ? { name: exception.name, message: exception.message, stack: exception.stack }
              : String(exception)
        },
        'unhandled_request_error'
      );

      res.status(500).json({
        code: ErrorCode.INTERNAL_ERROR,
        message: ErrorMeta[ErrorCode.INTERNAL_ERROR].message,
        data: null,
        requestId,
        timestamp: Date.now()
      });
      return;
    }

    const httpStatus = resolveHttpStatusFromError(normalized);
    const logPayload = {
      requestId,
      path: req.originalUrl || req.url,
      method: req.method,
      code: normalized.code,
      message: normalized.message
    };

    if (httpStatus >= 500) {
      this.logger.error(logPayload, 'biz_5xx');
    } else {
      this.logger.warn(logPayload, 'biz_error');
    }

    res.status(httpStatus).json({
      code: normalized.code,
      message: normalized.message || '请求失败',
      data: normalized.data ?? null,
      requestId,
      timestamp: Date.now()
    });
  }

  /**
   * 将已知框架异常或数据库唯一键冲突归一化为受控 AppError；未知系统异常返回 null
   */
  private normalizeException(exception: unknown): AppError | null {
    if (isAppError(exception)) {
      return exception;
    }

    // Multer 文件上传大小/字段异常转换
    if (
      typeof exception === 'object' &&
      exception !== null &&
      'name' in exception &&
      (exception as { name?: string }).name === 'MulterError'
    ) {
      const multerCode = (exception as { code?: string }).code;
      if (multerCode === 'LIMIT_FILE_SIZE') {
        return AppError.badRequest('上传文件大小超出限制');
      }
      return AppError.badRequest('文件上传字段或格式不合法');
    }

    // PostgreSQL 23505 唯一约束冲突并发竞态兜底
    if (
      typeof exception === 'object' &&
      exception !== null &&
      'code' in exception &&
      (exception as { code?: string }).code === '23505'
    ) {
      return AppError.conflict('记录已存在，请勿重复提交');
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const rawMsg =
        typeof response === 'string'
          ? response
          : typeof response === 'object' && response !== null && 'message' in response
            ? Array.isArray((response as { message: unknown }).message)
              ? (response as { message: string[] }).message.join('；')
              : String((response as { message: unknown }).message)
            : exception.message;

      if (status === 400 || status === 413) return AppError.badRequest(rawMsg);
      if (status === 401) return AppError.unauthorized(rawMsg);
      if (status === 403) return AppError.forbidden(rawMsg);
      if (status === 404) return AppError.notFound('请求的接口或资源不存在');
      if (status === 409) return AppError.conflict(rawMsg);
      if (status === 422) return AppError.business(rawMsg);
      if (status === 429) return AppError.tooManyRequests(rawMsg);
      if (status === 503) return new AppError('50300', rawMsg, response);
    }

    return null;
  }
}
