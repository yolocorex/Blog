/**
 * @fileoverview 企业级 Multipart 文件上传与前置安全校验拦截器工厂
 * @description
 *   统一封装 Multer 磁盘临时存储、单/多文件字段白名单、MIME 类型强校验、大小上限拦截、
 *   空文件 4KB 抽样检查、FormData `tagIds` JSON 字符串自动解析以及异常兜底临时文件清理。
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from '@nestjs/common';
import type { Request, Response } from 'express';
import multer from 'multer';
import { finalize, type Observable } from 'rxjs';
import { AppError } from '../errors/app.error';
import type { AuthenticatedRequest } from '../types';
import { clearCacheFiles, isUploadedFileEmpty } from '../utils/file.util';

export interface UploadFieldRule {
  /** 是否必传文件字段 */
  readonly require?: boolean;
  /** 是否允许同字段上传多个文件 */
  readonly multiple?: boolean;
  /** 允许的 MIME 类型白名单 */
  readonly type: readonly string[];
}

export type UploadConfigMap = Readonly<Record<string, UploadFieldRule>>;

/** 归一化后的上传文件结构（兼容旧业务代码读取 filepath / originalFilename / mimetype / size） */
export interface NormalizedUploadedFile {
  readonly fieldname: string;
  readonly originalFilename: string;
  readonly filepath: string;
  readonly mimetype: string;
  readonly size: number;
}

export type UploadedFilesMap = Record<string, NormalizedUploadedFile | NormalizedUploadedFile[]>;

export interface RequestWithUploadedFiles extends AuthenticatedRequest {
  uploadedFiles?: UploadedFilesMap;
}

const UPLOAD_TMP_DIR = path.join(os.tmpdir(), 'yolo-blog-uploads');

function ensureUploadTmpDir(): void {
  if (!fs.existsSync(UPLOAD_TMP_DIR)) {
    fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
  }
}

export class MultipartUploadInterceptor implements NestInterceptor {
  private readonly uploadMiddleware: ReturnType<multer.Multer['any']>;

  constructor(
    private readonly fileConfig: UploadConfigMap,
    private readonly maxSizeMb = 5
  ) {
    ensureUploadTmpDir();
    const storage = multer.diskStorage({
      destination: (_req, _file, cb) => {
        ensureUploadTmpDir();
        cb(null, UPLOAD_TMP_DIR);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '') || '';
        cb(null, `${randomUUID()}${ext}`);
      }
    });

    const instance = multer({
      storage,
      limits: {
        fileSize: this.maxSizeMb * 1024 * 1024
      }
    });
    this.uploadMiddleware = instance.any();
  }

  public async intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithUploadedFiles>();
    const res = http.getResponse<Response>();

    req.uploadedFilepaths = [];
    req.uploadedFiles = {};

    try {
      await new Promise<void>((resolve, reject) => {
        this.uploadMiddleware(req as unknown as Request, res, (err: unknown) => {
          if (err) reject(err);
          else resolve();
        });
      });

      const rawFiles = (req as unknown as { files?: Express.Multer.File[] }).files || [];
      const grouped = new Map<string, NormalizedUploadedFile[]>();

      for (const f of rawFiles) {
        if (f.path) {
          req.uploadedFilepaths.push(f.path);
        }
        const normalized: NormalizedUploadedFile = {
          fieldname: f.fieldname,
          originalFilename:
            Buffer.from(f.originalname || '', 'latin1').toString('utf8') || f.originalname,
          filepath: f.path,
          mimetype: f.mimetype,
          size: f.size
        };
        const arr = grouped.get(f.fieldname) || [];
        arr.push(normalized);
        grouped.set(f.fieldname, arr);
      }

      // 1. 拒绝白名单之外的非法文件字段
      for (const fieldName of grouped.keys()) {
        if (!this.fileConfig[fieldName]) {
          throw AppError.badRequest('请确保文件字段合法，避免上传不必要的文件');
        }
      }

      // 2. 逐项校验必传、单/多文件限制、MIME 类型与非空内容
      for (const [key, rule] of Object.entries(this.fileConfig)) {
        const list = grouped.get(key) || [];
        if (list.length === 0) {
          if (rule.require) {
            throw AppError.badRequest(`${key} 字段是必传参数`);
          }
          continue;
        }

        if (!rule.multiple && list.length > 1) {
          throw AppError.badRequest(`${key} 字段只允许上传一个文件`);
        }

        for (const file of list) {
          // Markdown 文件在不同浏览器/OS 下 MIME 可能为 text/markdown / text/plain / application/octet-stream
          const isMdFallback =
            file.originalFilename.toLowerCase().endsWith('.md') &&
            rule.type.some((t) => t.includes('markdown') || t === 'text/plain');
          if (!rule.type.includes(file.mimetype) && !isMdFallback) {
            throw AppError.badRequest('文件类型不合法');
          }

          if (await isUploadedFileEmpty(file.filepath, file.size, file.mimetype)) {
            throw AppError.badRequest(`${file.originalFilename || key} 文件内容不能为空`);
          }
        }

        req.uploadedFiles[key] = rule.multiple ? list : list[0]!;
      }

      // 3. 兼容 Multipart FormData 传入的 tagIds JSON 数组字符串，供后续 ValidationPipe 校验
      const bodyObj = req.body as Record<string, unknown> | undefined;
      if (bodyObj && typeof bodyObj.tagIds === 'string') {
        const trimmed = bodyObj.tagIds.trim();
        if (trimmed.startsWith('[')) {
          try {
            bodyObj.tagIds = JSON.parse(trimmed);
          } catch {
            throw AppError.badRequest('tagIds 格式必须为合法 JSON 数组');
          }
        }
      }

      // 请求流结束（含后续 ValidationPipe / 控制器抛错提前中断）时幂等兜底回收临时文件，杜绝 /tmp 泄漏
      return next.handle().pipe(
        finalize(() => {
          clearCacheFiles(req.uploadedFilepaths || [], 5000);
        })
      );
    } catch (err: unknown) {
      clearCacheFiles(req.uploadedFilepaths || [], 1000);
      if (err instanceof AppError) {
        throw err;
      }
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'LIMIT_FILE_SIZE'
      ) {
        throw AppError.badRequest(`文件大小超过 ${this.maxSizeMb}MB 限制`);
      }
      throw err;
    }
  }
}

/**
 * 声明式文件上传校验装饰器（在全局 ValidationPipe 执行之前解析并校验 Multipart 文件）
 */
export function UploadFiles(fileConfig: UploadConfigMap, maxSizeMb = 5) {
  return UseInterceptors(new MultipartUploadInterceptor(fileConfig, maxSizeMb));
}
