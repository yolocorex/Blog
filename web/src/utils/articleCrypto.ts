/*
 * @Description: 文章正文前端内存解密工具（基于原生 Web Crypto API AES-256-GCM，零 Storage 落盘）
 */

export interface ProtectedArticleContent {
  v: number;
  alg: string;
  iv: string;
  nonce: string;
  ts: number;
  cipher: string;
}

const SUPPORTED_VERSION = 1;
const SUPPORTED_ALG = 'AES-256-GCM';
const DEFAULT_DERIVE_SALT = 'yolo-blog::article-content::v1';

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前浏览器环境不支持 Web Crypto API，无法解密受保护文章内容');
  }
  return subtle;
}

/**
 * 在浏览器内存中一次性解封后端下发的 AES-256-GCM 文章正文信封
 */
export async function unsealArticleContent(
  articleId: string,
  envelope: ProtectedArticleContent
): Promise<string> {
  if (!envelope || envelope.v !== SUPPORTED_VERSION || envelope.alg !== SUPPORTED_ALG) {
    throw new Error('不支持的文章加密信封格式');
  }

  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const material = `${String(articleId)}:${String(envelope.nonce)}:${String(envelope.ts)}:${DEFAULT_DERIVE_SALT}`;
  const rawKey = await subtle.digest('SHA-256', encoder.encode(material));

  const aesKey = await subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt']);
  const iv = base64ToUint8Array(envelope.iv);
  const cipherBytes = base64ToUint8Array(envelope.cipher);

  const decryptedBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipherBytes);

  return new TextDecoder().decode(decryptedBuffer);
}
