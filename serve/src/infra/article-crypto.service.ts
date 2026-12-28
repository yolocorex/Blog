/**
 * @fileoverview 文章正文动态传输加密服务（AES-256-GCM 每请求随机 IV/Nonce 信封）
 * @description
 *   防止爬虫或浏览器 DevTools 直接抓取静态明文 Markdown，同时与前端 Web Crypto `SubtleCrypto.decrypt('AES-GCM')`
 *   保持 16 字节尾部 AuthTag 字节级原生兼容。
 */
import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { EntityId } from '../common/types';

export const ENVELOPE_VERSION = 1 as const;
export const ENVELOPE_ALG = 'AES-256-GCM' as const;
const AUTH_TAG_BYTES = 16;
const DEFAULT_DERIVE_SALT = 'yolo-blog::article-content::v1';

export interface SealedArticleEnvelope {
  readonly v: typeof ENVELOPE_VERSION;
  readonly alg: typeof ENVELOPE_ALG;
  readonly iv: string;
  readonly nonce: string;
  readonly ts: number;
  readonly cipher: string;
}

function getDeriveSalt(): string {
  return process.env.ARTICLE_CONTENT_SALT || DEFAULT_DERIVE_SALT;
}

function deriveArticleKey(articleId: EntityId, nonce: string, ts: number): Buffer {
  const material = `${String(articleId)}:${String(nonce)}:${String(ts)}:${getDeriveSalt()}`;
  return crypto.createHash('sha256').update(material, 'utf8').digest();
}

/**
 * 将文章 Markdown 正文封装为每请求唯一的 AES-256-GCM 认证加密信封
 */
export function sealArticleContent(articleId: EntityId, plaintext: string): SealedArticleEnvelope {
  const iv = crypto.randomBytes(12);
  const nonce = crypto.randomBytes(16).toString('hex');
  const ts = Date.now();
  const key = deriveArticleKey(articleId, nonce, ts);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext || ''), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const combined = Buffer.concat([encrypted, authTag]);

  return {
    v: ENVELOPE_VERSION,
    alg: ENVELOPE_ALG,
    iv: iv.toString('base64'),
    nonce,
    ts,
    cipher: combined.toString('base64')
  };
}

/**
 * 验签并解密文章正文密文信封（任何密文篡改或跨文章 ID 混用均触发 GCM 认证失败抛错）
 */
export function unsealArticleContent(articleId: EntityId, envelope: SealedArticleEnvelope): string {
  if (!envelope || envelope.v !== ENVELOPE_VERSION || envelope.alg !== ENVELOPE_ALG) {
    throw new Error('Invalid article content envelope');
  }

  const iv = Buffer.from(envelope.iv, 'base64');
  const combined = Buffer.from(envelope.cipher, 'base64');
  if (combined.length < AUTH_TAG_BYTES) {
    throw new Error('Corrupted article cipher payload');
  }

  const ciphertext = combined.subarray(0, combined.length - AUTH_TAG_BYTES);
  const authTag = combined.subarray(combined.length - AUTH_TAG_BYTES);
  const key = deriveArticleKey(articleId, envelope.nonce, envelope.ts);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

@Injectable()
export class ArticleCryptoService {
  public sealArticleContent(articleId: EntityId, plaintext: string): SealedArticleEnvelope {
    return sealArticleContent(articleId, plaintext);
  }

  public unsealArticleContent(articleId: EntityId, envelope: SealedArticleEnvelope): string {
    return unsealArticleContent(articleId, envelope);
  }
}
