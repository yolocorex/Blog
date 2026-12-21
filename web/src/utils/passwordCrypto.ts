/**
 * 认证密码传输层非对称加密工具（Web Crypto RSA-OAEP-256）
 *
 * - 与后端 `serve/src/infra/passwordCrypto.service.js` 严格对齐：`enc:v1:<keyId>:<base64>`
 * - 零第三方依赖，复用原生 `crypto.subtle`，具备单飞公钥缓存与服务端重启密钥轮换自动重试能力
 */

export interface AuthPublicKeyPayload {
  keyId: string;
  publicKey: string;
  algorithm: string;
}

interface CachedPublicKey {
  keyId: string;
  cryptoKey: CryptoKey;
}

const ENVELOPE_PREFIX = 'enc:v1:';

let cachedKey: CachedPublicKey | null = null;
let inflightKeyPromise: Promise<CachedPublicKey> | null = null;

/**
 * 将 SPKI PEM 公钥转换为 DER 二进制 ArrayBuffer
 */
function pemToArrayBuffer(pem: string): ArrayBuffer {
  const base64Body = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(base64Body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * 将 ArrayBuffer 转为标准 Base64 字符串
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] as number);
  }
  return btoa(binary);
}

/**
 * 获取当前运行环境的 Web Crypto SubtleCrypto 实例
 */
function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前浏览器环境不支持 Web Crypto 加密，请通过 HTTPS 或 localhost 访问');
  }
  return subtle;
}

/**
 * 使用指定 SPKI PEM 公钥与 keyId 加密明文密码（纯函数，便于单元测试独立调用）
 */
export async function encryptPasswordWithKey(
  plaintext: string,
  keyInfo: AuthPublicKeyPayload
): Promise<string> {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(ENVELOPE_PREFIX)) return plaintext;

  const subtle = getSubtleCrypto();
  const der = pemToArrayBuffer(keyInfo.publicKey);
  const cryptoKey = await subtle.importKey(
    'spki',
    der,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );

  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await subtle.encrypt({ name: 'RSA-OAEP' }, cryptoKey, encoded);
  return `${ENVELOPE_PREFIX}${keyInfo.keyId}:${arrayBufferToBase64(encrypted)}`;
}

/**
 * 拉取并缓存服务端加密公钥（并发调用合并为单次网络请求）
 */
async function resolveCachedPublicKey(
  fetcher: () => Promise<AuthPublicKeyPayload>
): Promise<CachedPublicKey> {
  if (cachedKey) return cachedKey;

  if (!inflightKeyPromise) {
    inflightKeyPromise = (async () => {
      const payload = await fetcher();
      const subtle = getSubtleCrypto();
      const der = pemToArrayBuffer(payload.publicKey);
      const cryptoKey = await subtle.importKey(
        'spki',
        der,
        { name: 'RSA-OAEP', hash: 'SHA-256' },
        false,
        ['encrypt']
      );
      cachedKey = { keyId: payload.keyId, cryptoKey };
      return cachedKey;
    })().finally(() => {
      inflightKeyPromise = null;
    });
  }

  return inflightKeyPromise;
}

/**
 * 使用缓存的服务端公钥加密单个密码字段
 */
export async function encryptPassword(
  plaintext: string,
  fetcher: () => Promise<AuthPublicKeyPayload>
): Promise<string> {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(ENVELOPE_PREFIX)) return plaintext;

  const { keyId, cryptoKey } = await resolveCachedPublicKey(fetcher);
  const subtle = getSubtleCrypto();
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await subtle.encrypt({ name: 'RSA-OAEP' }, cryptoKey, encoded);
  return `${ENVELOPE_PREFIX}${keyId}:${arrayBufferToBase64(encrypted)}`;
}

/**
 * 清空本地缓存的加密公钥（用于服务端重启轮换密钥后刷新）
 */
export function clearPublicKeyCache(): void {
  cachedKey = null;
  inflightKeyPromise = null;
}

/**
 * 判断后端错误是否为公钥过期导致的拒绝（STALE_PUBLIC_KEY）
 */
function isStalePublicKeyError(error: unknown): boolean {
  const errObj = error as {
    response?: { data?: { data?: { reason?: string } } };
  };
  return errObj?.response?.data?.data?.reason === 'STALE_PUBLIC_KEY';
}

/**
 * 包装含加密密码字段的请求：若服务端重启导致本地公钥过期，自动刷新公钥并重试一次
 */
export async function withPasswordEncryptionRetry<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (isStalePublicKeyError(error)) {
      clearPublicKeyCache();
      return action();
    }
    throw error;
  }
}
