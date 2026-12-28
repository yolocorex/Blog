/**
 * @fileoverview 声明式 AOP 操作审计日志拦截器（ADR-005）
 * @description
 *   核心安全与高并发设计：
 *   1. 敏感凭据递归脱敏：自动将任意嵌套层级的密码、Token、验证码、Cookie 替换为 `'***'`；
 *   2. 大字段截断保护：单字符串上限 200 字，数组上限 20 项，总 JSON 快照上限 4KB，防止 Markdown 正文撑爆日志表；
 *   3. 异步 Fail-Open：通过 `setImmediate` 脱离请求响应主路径落库，即使审计写库失败也绝不阻断主业务响应。
 */
import {
  Inject,
  Injectable,
  Optional,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { ErrorCode } from '../constants/err.type';
import { AUDIT_LOG_KEY } from '../constants/metadata.constants';
import { isAppError } from '../errors/app.error';
import { AppLoggerService } from '../logger/app-logger.service';
import type { AuditLogMetadata, AuthenticatedRequest, EntityId } from '../types';

export const AUDIT_LOG_WRITER_TOKEN = Symbol('AUDIT_LOG_WRITER_TOKEN');

export interface OperationLogWriteEntry {
  readonly requestId: string;
  readonly operatorId: EntityId | null;
  readonly operatorName: string;
  readonly operatorRole: number | null;
  readonly module: string;
  readonly action: string;
  readonly description: string;
  readonly targetType: string | null;
  readonly targetId: string | null;
  readonly httpMethod: string;
  readonly requestPath: string;
  readonly requestParams: Record<string, unknown> | null;
  readonly status: 0 | 1;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly ip: string;
  readonly userAgent: string;
  readonly durationMs: number;
}

export type AuditLogWriter = (entry: OperationLogWriteEntry) => Promise<unknown>;

/** 敏感字段名正则（不区分大小写） */
const SENSITIVE_KEY_PATTERN = /pass(word|wd)?|secret|token|cookie|authorization|emailcode|^code$/i;
const MAX_STRING_LENGTH = 200;
const MAX_DEPTH = 4;
const MAX_ARRAY_ITEMS = 20;
const MAX_PARAMS_BYTES = 4096;

/**
 * 递归脱敏并按长度/深度阈值安全裁剪任意入参值
 */
export function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      return `${value.slice(0, MAX_STRING_LENGTH)}...(truncated:${value.length})`;
    }
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (depth >= MAX_DEPTH) {
    return '[MaxDepth]';
  }

  if (Array.isArray(value)) {
    const sliced = value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeValue(item, depth + 1));
    if (value.length > MAX_ARRAY_ITEMS) {
      sliced.push(`...(+${value.length - MAX_ARRAY_ITEMS} more)`);
    }
    return sliced;
  }

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY_PATTERN.test(key) ? '***' : sanitizeValue(val, depth + 1);
    }
    return result;
  }

  return String(value);
}

interface SafeFileAuditSummary {
  fieldname?: string;
  name: string;
  size: number;
  mimetype: string;
}

/**
 * 提取单个上传文件的安全元数据摘要（严禁将服务器本地 `/tmp` 路径、destination 或二进制流写入审计表）
 */
function toSafeFileSummary(raw: unknown): SafeFileAuditSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const nameCandidate = item.originalFilename ?? item.originalname ?? item.name ?? '';
  const sizeCandidate = typeof item.size === 'number' ? item.size : Number(item.size || 0);
  const mimeCandidate = item.mimetype ?? item.type ?? '';
  const summary: SafeFileAuditSummary = {
    name: String(nameCandidate || '').slice(0, 255),
    size: Number.isFinite(sizeCandidate) ? sizeCandidate : 0,
    mimetype: String(mimeCandidate || '').slice(0, 128)
  };
  if (typeof item.fieldname === 'string' && item.fieldname) {
    summary.fieldname = item.fieldname.slice(0, 64);
  }
  return summary;
}

/**
 * 归一化提取单/多字段上传文件审计摘要（优先使用已完成 UTF-8 文件名解码的 `uploadedFiles`）
 */
function summarizeUploadedFiles(rawFiles: unknown): unknown {
  if (Array.isArray(rawFiles)) {
    return rawFiles
      .map((entry) => toSafeFileSummary(entry))
      .filter((entry): entry is SafeFileAuditSummary => entry !== null);
  }
  if (rawFiles && typeof rawFiles === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rawFiles as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        result[key] = val
          .map((entry) => toSafeFileSummary(entry))
          .filter((entry): entry is SafeFileAuditSummary => entry !== null);
      } else {
        const single = toSafeFileSummary(val);
        if (single) result[key] = single;
      }
    }
    return Object.keys(result).length > 0 ? result : undefined;
  }
  return undefined;
}

/**
 * 提取请求入参（兼容 Express Request 与单元测试传入的类请求快照对象），完成脱敏与 4KB 字节封顶
 */
export function sanitizeAuditPayload(reqLike: {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  request?: { body?: Record<string, unknown>; files?: Record<string, unknown> };
  uploadedFiles?: Record<string, unknown>;
  file?: { originalname?: string; originalFilename?: string; size?: number; mimetype?: string };
  files?: unknown;
}): Record<string, unknown> | null {
  const snapshot: Record<string, unknown> = {};
  const body = reqLike.body ?? reqLike.request?.body;

  if (reqLike.params && Object.keys(reqLike.params).length > 0) {
    snapshot.params = sanitizeValue(reqLike.params);
  }
  if (reqLike.query && Object.keys(reqLike.query).length > 0) {
    snapshot.query = sanitizeValue(reqLike.query);
  }
  if (body && typeof body === 'object' && Object.keys(body).length > 0) {
    snapshot.body = sanitizeValue(body);
  }

  const hasUploadedFiles =
    reqLike.uploadedFiles &&
    typeof reqLike.uploadedFiles === 'object' &&
    Object.keys(reqLike.uploadedFiles).length > 0;

  if (hasUploadedFiles) {
    const summarized = summarizeUploadedFiles(reqLike.uploadedFiles);
    if (summarized !== undefined) snapshot.files = summarized;
  } else if (reqLike.file) {
    const single = toSafeFileSummary(reqLike.file);
    if (single) snapshot.file = single;
  } else {
    const rawFiles = reqLike.files ?? reqLike.request?.files;
    if (rawFiles && typeof rawFiles === 'object') {
      const summarized = summarizeUploadedFiles(rawFiles);
      if (summarized !== undefined) snapshot.files = summarized;
    }
  }

  if (Object.keys(snapshot).length === 0) return null;

  try {
    const serialized = JSON.stringify(snapshot);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_PARAMS_BYTES) {
      return {
        truncated: true,
        preview: serialized.slice(0, 1024)
      };
    }
    return snapshot;
  } catch {
    return null;
  }
}

function resolveTargetId(req: AuthenticatedRequest, responseData: unknown): string | null {
  if (req.auditTargetId) return String(req.auditTargetId);
  if (req.params?.id) return String(req.params.id);

  const unwrapped =
    typeof responseData === 'object' &&
    responseData !== null &&
    'data' in responseData &&
    ('__DynamicMessage' in responseData ||
      ('code' in responseData && (responseData as { code?: unknown }).code === '200'))
      ? (responseData as { data: unknown }).data
      : responseData;

  if (
    typeof unwrapped === 'object' &&
    unwrapped !== null &&
    'id' in unwrapped &&
    (unwrapped as { id?: unknown }).id !== undefined
  ) {
    return String((unwrapped as { id: unknown }).id);
  }

  const bodyObj = req.body as Record<string, unknown> | undefined;
  const ids = bodyObj?.ids ?? (req.query as Record<string, unknown> | undefined)?.ids;
  if (Array.isArray(ids) && ids.length > 0) {
    const preview = ids.slice(0, 5).map(String).join(',');
    return ids.length > 5 ? `${preview},...(${ids.length})` : preview;
  }

  return null;
}

function resolveOperator(req: AuthenticatedRequest): {
  operatorId: EntityId | null;
  operatorName: string;
  operatorRole: number | null;
} {
  const user = req.user || req.auditOperator || null;
  if (user) {
    return {
      operatorId: user.userId ? String(user.userId) : null,
      operatorName: String(user.username || user.email || 'unknown').slice(0, 64),
      operatorRole: typeof user.role === 'number' ? user.role : null
    };
  }

  const body = (req.body as Record<string, unknown> | undefined) || {};
  const fallbackName = body.username || body.email || body.account || 'anonymous';
  return {
    operatorId: null,
    operatorName: String(fallbackName).slice(0, 64),
    operatorRole: 4
  };
}

@Injectable()
export class OperationLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly logger: AppLoggerService,
    @Optional()
    @Inject(AUDIT_LOG_WRITER_TOKEN)
    private readonly writer?: AuditLogWriter
  ) {}

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const metadata = this.reflector.getAllAndOverride<AuditLogMetadata | undefined>(AUDIT_LOG_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    if (!metadata || !this.writer) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const startedAt = Date.now();
    const persistFn = this.writer;

    const enqueueWrite = (responseData: unknown, caughtErr: unknown): void => {
      const durationMs = Math.max(0, Date.now() - startedAt);
      const { operatorId, operatorName, operatorRole } = resolveOperator(req);
      const isSuccess = !caughtErr;

      let errorCode: string | null = null;
      let errorMessage: string | null = null;
      if (caughtErr) {
        if (isAppError(caughtErr)) {
          errorCode = caughtErr.code;
          errorMessage = String(caughtErr.message || '').slice(0, 255);
        } else {
          errorCode = ErrorCode.INTERNAL_ERROR;
          errorMessage = '服务器内部错误';
        }
      }

      const rawTargetId = resolveTargetId(req, responseData);
      const entry: OperationLogWriteEntry = {
        requestId: String(req.requestId || '').slice(0, 64),
        operatorId,
        operatorName,
        operatorRole,
        module: String(metadata.module).slice(0, 32),
        action: String(metadata.action).slice(0, 64),
        description: String(metadata.description || '').slice(0, 255),
        targetType: metadata.targetType ? String(metadata.targetType).slice(0, 32) : null,
        targetId: rawTargetId ? String(rawTargetId).slice(0, 128) : null,
        httpMethod: String(req.method || '').slice(0, 10),
        requestPath: String(req.baseUrl ? `${req.baseUrl}${req.path}` : req.path || req.url).slice(
          0,
          255
        ),
        requestParams: sanitizeAuditPayload(req),
        status: isSuccess ? 1 : 0,
        errorCode,
        errorMessage,
        ip: String(req.ip || '').slice(0, 64),
        userAgent: String(req.headers?.['user-agent'] || '').slice(0, 500),
        durationMs
      };

      setImmediate(() => {
        Promise.resolve(persistFn(entry)).catch((writeErr: unknown) => {
          this.logger.warn(
            {
              err: writeErr instanceof Error ? writeErr.message : String(writeErr),
              requestId: entry.requestId,
              module: entry.module,
              action: entry.action
            },
            'operation_log_persist_failed'
          );
        });
      });
    };

    return next.handle().pipe(
      tap({
        next: (data) => enqueueWrite(data, null),
        error: (err: unknown) => enqueueWrite(null, err)
      })
    );
  }
}
