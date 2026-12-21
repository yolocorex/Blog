import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPublicKeyCache,
  encryptPassword,
  encryptPasswordWithKey,
  withPasswordEncryptionRetry,
  type AuthPublicKeyPayload
} from '@/utils/passwordCrypto';

function toBase64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

async function createTestRsaKeyPair(): Promise<{
  keyInfo: AuthPublicKeyPayload;
  privateKey: CryptoKey;
}> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256'
    },
    true,
    ['encrypt', 'decrypt']
  );
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  const publicKey = `-----BEGIN PUBLIC KEY-----\n${toBase64(spki)}\n-----END PUBLIC KEY-----`;
  const keyId = `k${Math.random().toString(16).slice(2, 10)}`;
  return { keyInfo: { keyId, publicKey, algorithm: 'RSA-OAEP-256' }, privateKey: pair.privateKey };
}

describe('passwordCrypto (Web Crypto RSA-OAEP-256)', () => {
  beforeEach(() => {
    clearPublicKeyCache();
  });

  it('encrypts password with Web Crypto so Node crypto.privateDecrypt recovers exact plaintext', async () => {
    const { keyInfo, privateKey } = await createTestRsaKeyPair();
    const plaintext = 'Pass@123456';

    const envelope = await encryptPasswordWithKey(plaintext, keyInfo);
    expect(envelope.startsWith(`enc:v1:${keyInfo.keyId}:`)).toBe(true);

    const cipherBase64 = envelope.slice(`enc:v1:${keyInfo.keyId}:`.length);
    const bin = atob(cipherBase64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const plainBuf = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, bytes);
    const decrypted = new TextDecoder().decode(plainBuf);

    expect(decrypted).toBe(plaintext);
  });

  it('deduplicates concurrent public-key fetches and caches key in memory', async () => {
    const { keyInfo } = await createTestRsaKeyPair();
    const fetcher = vi.fn(async () => keyInfo);

    const [c1, c2] = await Promise.all([
      encryptPassword('oldPass123', fetcher),
      encryptPassword('newPass456', fetcher)
    ]);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(c1.startsWith(`enc:v1:${keyInfo.keyId}:`)).toBe(true);
    expect(c2.startsWith(`enc:v1:${keyInfo.keyId}:`)).toBe(true);
    expect(c1).not.toBe(c2);
  });

  it('automatically clears cached public key and retries once on STALE_PUBLIC_KEY', async () => {
    const first = await createTestRsaKeyPair();
    const second = await createTestRsaKeyPair();
    const fetcher = vi
      .fn<() => Promise<AuthPublicKeyPayload>>()
      .mockResolvedValueOnce(first.keyInfo)
      .mockResolvedValueOnce(second.keyInfo);

    let attempts = 0;
    const result = await withPasswordEncryptionRetry(async () => {
      attempts += 1;
      const encrypted = await encryptPassword('123456', fetcher);
      if (attempts === 1) {
        throw {
          response: {
            data: {
              code: '40000',
              data: { reason: 'STALE_PUBLIC_KEY' }
            }
          }
        };
      }
      return encrypted;
    });

    expect(attempts).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.startsWith(`enc:v1:${second.keyInfo.keyId}:`)).toBe(true);
  });
});
