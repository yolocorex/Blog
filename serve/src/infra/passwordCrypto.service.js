/*
 * @Description: 认证凭据传输层非对称加密服务（RSA-OAEP-256：支持环境变量固定密钥对或启动自动生成，前后端零额外依赖）
 */
const crypto = require('crypto');

const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

/** 密文信封前缀：enc:v1:<keyId>:<base64Ciphertext> */
const ENVELOPE_PREFIX = 'enc:v1:';

/** 前端 Web Crypto 与后端 Node crypto 约定的统一算法标识 */
const ALGORITHM = 'RSA-OAEP-256';

/** 密钥指纹长度（十六进制字符数） */
const KEY_ID_LENGTH = 16;

let cachedKeyPair = null;

/**
 * 规范化环境变量中的 PEM 字符串（支持单行 \n 转义写法）
 *
 * @param {string|undefined} raw 原始环境变量值
 * @returns {string}
 */
function normalizePem(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/\\n/g, '\n').trim();
}

/**
 * 计算公钥指纹作为 keyId，用于服务端重启轮换后快速识别客户端缓存公钥是否过期
 *
 * @param {string} publicKeyPem SPKI 公钥 PEM
 * @returns {string}
 */
function computeKeyId(publicKeyPem) {
  return crypto.createHash('sha256').update(publicKeyPem).digest('hex').slice(0, KEY_ID_LENGTH);
}

/**
 * 初始化或返回已缓存的 RSA-2048 密钥对
 *
 * - 若同时配置 `AUTH_RSA_PUBLIC_KEY` 与 `AUTH_RSA_PRIVATE_KEY`（多实例集群推荐），优先使用配置密钥；
 * - 否则在进程启动首次访问时自动生成 2048 位内存密钥对，确保本地开发零配置开箱即用。
 *
 * @returns {{ keyId: string, publicKey: string, privateKey: string, algorithm: string }}
 */
function getOrCreateKeyPair() {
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

  logger.info({ keyId: cachedKeyPair.keyId, algorithm: ALGORITHM }, 'auth_rsa_keypair_generated');
  return cachedKeyPair;
}

/**
 * 获取供前端加密密码使用的公钥元信息
 *
 * @returns {{ keyId: string, publicKey: string, algorithm: string }}
 */
function getPublicKeyInfo() {
  const { keyId, publicKey, algorithm } = getOrCreateKeyPair();
  return { keyId, publicKey, algorithm };
}

/**
 * 判断字段值是否为本服务约定的加密信封格式
 *
 * @param {unknown} value 待检测值
 * @returns {boolean}
 */
function isEncryptedPayload(value) {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

/**
 * 使用当前公钥加密明文密码（用于单元测试与内部联调验证）
 *
 * @param {string} plaintext 明文密码
 * @returns {string} `enc:v1:<keyId>:<base64>` 密文信封
 */
function encryptPassword(plaintext) {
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
 * 解密请求体中的密码字段
 *
 * @param {unknown} value 请求入参中的密码值
 * @param {object} [options] 解密选项
 * @param {boolean} [options.required] 是否强制要求密文传输（默认读取 `AUTH_REQUIRE_ENCRYPTED_PASSWORD === 'true'`）
 * @returns {unknown} 解密后的明文字符串（非字符串或空值原样返回交由 Joi 校验）
 */
function decryptPassword(value, options = {}) {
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
 * 重置内存缓存密钥对（仅限单元测试模拟服务重启/密钥轮换场景使用）
 */
function _resetKeyPairForTest() {
  cachedKeyPair = null;
}

module.exports = {
  ENVELOPE_PREFIX,
  ALGORITHM,
  getPublicKeyInfo,
  isEncryptedPayload,
  encryptPassword,
  decryptPassword,
  _resetKeyPairForTest
};
