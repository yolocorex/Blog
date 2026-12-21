/*
 * @Description: 文章正文动态传输加密服务（AES-256-GCM 每请求随机 IV/Nonce，防 DevTools Network 直接抓取原始 Markdown）
 */
const crypto = require('crypto');

const ENVELOPE_VERSION = 1;
const ENVELOPE_ALG = 'AES-256-GCM';
const AUTH_TAG_BYTES = 16;

/** 派生盐值（与前端内存解密器约定一致，可由环境变量覆写） */
const DEFAULT_DERIVE_SALT = 'yolo-blog::article-content::v1';

function getDeriveSalt() {
  return process.env.ARTICLE_CONTENT_SALT || DEFAULT_DERIVE_SALT;
}

/**
 * 基于文章 ID + 请求级随机数 + 时间戳通过 SHA-256 派生一次性 256-bit AES 密钥
 */
function deriveArticleKey(articleId, nonce, ts) {
  const material = `${String(articleId)}:${String(nonce)}:${String(ts)}:${getDeriveSalt()}`;
  return crypto.createHash('sha256').update(material, 'utf8').digest();
}

/**
 * 将文章正文封装为每请求唯一的 AES-256-GCM 密文信封（cipher 拼接 16 字节 authTag，与 Web Crypto AES-GCM 原生字节兼容）
 *
 * @param {string} articleId 文章雪花 ID
 * @param {string} plaintext 原始 Markdown 正文
 * @returns {{ v: number, alg: string, iv: string, nonce: string, ts: number, cipher: string }}
 */
function sealArticleContent(articleId, plaintext) {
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
 * 解密文章正文密文信封（用于后端单元测试及端到端校验）
 *
 * @param {string} articleId 文章雪花 ID
 * @param {{ v: number, alg: string, iv: string, nonce: string, ts: number, cipher: string }} envelope 密文信封
 * @returns {string}
 */
function unsealArticleContent(articleId, envelope) {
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

module.exports = {
  ENVELOPE_VERSION,
  ENVELOPE_ALG,
  sealArticleContent,
  unsealArticleContent
};
