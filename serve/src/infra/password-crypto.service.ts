/**
 * @fileoverview 密码传输层 RSA-OAEP-256 非对称加解密服务与前置解密拦截器
 * @description
 *   为什么采用 NestInterceptor 在前置阶段原地解密密码字段：
 *   NestJS 请求管道顺序为 `Guard -> Interceptor(pre) -> Global ValidationPipe -> Controller`。
 *   在 Interceptor 前置阶段将 `enc:v1:<keyId>:<base64>` 还原为真实明文密码后，
 *   下游 `ValidationPipe` 的 `@Length(6, 32)` 等 DTO 规则即可无缝校验真实密码强度！
 */
import crypto from 'node:crypto';
import {
  Injectable,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { AppError } from '../common/errors/app.error';
import { rootPinoLogger } from '../common/logger/app-logger.service';
import type { AuthenticatedRequest } from '../common/types';

export const ENVELOPE_PREFIX = 'enc:v1:';
export const ALGORITHM = 'RSA-OAEP-256';
const KEY_ID_LENGTH = 16;

export interface RsaKeyPairBundle {
  readonly keyId: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly algorithm: string;
}

export interface RsaPublicKeyInfo {
  readonly keyId: string;
  readonly publicKey: string;
  readonly algorithm: string;
}

let cachedKeyPair: RsaKeyPairBundle | null = null;

function normalizePem(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/\\n/g, '\n').trim();
}

function computeKeyId(publicKeyPem: string): string {
  return crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, KEY_ID_LENGTH);
}

function getOrCreateKeyPair(): RsaKeyPairBundle {
  if (cachedKeyPair) return cachedKeyPair;

  const envPub = normalizePem(process.env.AUTH_RSA_PUBLIC_KEY);
  const envPriv = normalizePem(process.env.AUTH_RSA_PRIVATE_KEY);

  if (envPub && envPriv) {
    cachedKeyPair = {
      keyId: computeKeyId(envPub),
      publicKey: envPub,
      privateKey: envPriv,
      algorithm: ALGORITHM
    };
    return cachedKeyPair;
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  cachedKeyPair = {
    keyId: computeKeyId(publicKey),
    publicKey,
    privateKey,
    algorithm: ALGORITHM
  };

  rootPinoLogger.info(
    { keyId: cachedKeyPair.keyId, algorithm: ALGORITHM },
    'auth_rsa_keypair_generated'
  );
  return cachedKeyPair;
}

/**
 * 获取供前端 Web Crypto 加密密码使用的 RSA-OAEP-256 公钥元信息
 */
export function getPublicKeyInfo(): RsaPublicKeyInfo {
  const { keyId, publicKey, algorithm } = getOrCreateKeyPair();
  return { keyId, publicKey, algorithm };
}

/**
 * 判断字段值是否为 `enc:v1:` RSA 密文信封
 */
export function isEncryptedPayload(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

/**
 * 使用当前公钥加密明文密码（供单测与联调使用）
 */
export function encryptPassword(plaintext: string): string {
  const { keyId, publicKey } = getOrCreateKeyPair();
  const encrypted = crypto.publicEncrypt(
    {
      key: publicKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256'
    },
    Buffer.from(String(plaintext), 'utf8')
  );
  return `${ENVELOPE_PREFIX}${keyId}:${encrypted.toString('base64')}`;
}

/**
 * 解密请求入参中的密码字段
 *
 * @throws {AppError} `40000` 密文损坏、缺少强制加密或公钥已轮换（`STALE_PUBLIC_KEY`）
 */
export function decryptPassword(value: unknown, options: { required?: boolean } = {}): unknown {
  if (typeof value !== 'string' || value.length === 0) {
    return value;
  }

  const required =
    options.required !== undefined
      ? Boolean(options.required)
      : process.env.AUTH_REQUIRE_ENCRYPTED_PASSWORD === 'true';

  if (!isEncryptedPayload(value)) {
    if (required) {
      throw AppError.badRequest('密码必须使用服务端公钥加密后传输', {
        reason: 'ENCRYPTION_REQUIRED'
      });
    }
    return value;
  }

  const rest = value.slice(ENVELOPE_PREFIX.length);
  const sepIndex = rest.indexOf(':');
  if (sepIndex <= 0 || sepIndex === rest.length - 1) {
    throw AppError.badRequest('密码密文格式不合法，请刷新页面后重试', {
      reason: 'INVALID_CIPHERTEXT'
    });
  }

  const keyId = rest.slice(0, sepIndex);
  const cipherBase64 = rest.slice(sepIndex + 1);
  const keyPair = getOrCreateKeyPair();

  if (keyId !== keyPair.keyId) {
    throw AppError.badRequest('密码加密公钥已更新，请重新提交', {
      reason: 'STALE_PUBLIC_KEY'
    });
  }

  try {
    const decrypted = crypto.privateDecrypt(
      {
        key: keyPair.privateKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      Buffer.from(cipherBase64, 'base64')
    );
    return decrypted.toString('utf8');
  } catch {
    throw AppError.badRequest('密码密文解密失败，请刷新页面后重试', {
      reason: 'DECRYPT_FAILED'
    });
  }
}

/**
 * 原地解密对象中指定的多个密码字段（供拦截器与单测复用）
 */
export function decryptPasswordFieldsInBody(
  body: Record<string, unknown> | undefined | null,
  fieldNames: readonly string[] = ['password']
): void {
  if (!body || typeof body !== 'object') return;
  for (const field of fieldNames) {
    if (Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined) {
      body[field] = decryptPassword(body[field]);
    }
  }
}

/** 仅限单元测试模拟密钥对轮换重置 */
export function _resetKeyPairForTest(): void {
  cachedKeyPair = null;
}

@Injectable()
export class PasswordCryptoService {
  public getPublicKeyInfo(): RsaPublicKeyInfo {
    return getPublicKeyInfo();
  }

  public encryptPassword(plaintext: string): string {
    return encryptPassword(plaintext);
  }

  public decryptPassword(value: unknown, options?: { required?: boolean }): unknown {
    return decryptPassword(value, options);
  }
}

/**
 * 前置密码字段原地解密拦截器（在 ValidationPipe 执行前完成 RSA-OAEP-256 解密）
 */
export class DecryptPasswordInterceptor implements NestInterceptor {
  private readonly fields: readonly string[];

  constructor(...fields: string[]) {
    this.fields = fields.length > 0 ? fields : ['password'];
  }

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    decryptPasswordFieldsInBody(req.body as Record<string, unknown> | undefined, this.fields);
    return next.handle();
  }
}

/**
 * 声明式控制器方法装饰器：自动解密请求体中指定的密码字段
 */
export function DecryptPasswords(...fields: string[]) {
  return UseInterceptors(new DecryptPasswordInterceptor(...fields));
}
