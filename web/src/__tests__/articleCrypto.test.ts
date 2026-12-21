import { describe, expect, it } from 'vitest';
import { unsealArticleContent, type ProtectedArticleContent } from '@/utils/articleCrypto';

const SALT = 'yolo-blog::article-content::v1';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function sealWithWebCrypto(
  articleId: string,
  plaintext: string
): Promise<ProtectedArticleContent> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const nonceBytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const nonce = Array.from(nonceBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const ts = Date.now();

  const encoder = new TextEncoder();
  const material = `${articleId}:${nonce}:${ts}:${SALT}`;
  const rawKey = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(material));
  const aesKey = await globalThis.crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoder.encode(plaintext)
  );

  return {
    v: 1,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    nonce,
    ts,
    cipher: bytesToBase64(new Uint8Array(encryptedBuffer))
  };
}

describe('articleCrypto.unsealArticleContent', () => {
  it('decrypts a valid AES-256-GCM article envelope in memory', async () => {
    const articleId = '260163438876037120';
    const markdown = '# 文章正文防抓取\n\n```ts\nconst safe = true;\n```\n中文内容 ✨';
    const envelope = await sealWithWebCrypto(articleId, markdown);

    const decrypted = await unsealArticleContent(articleId, envelope);
    expect(decrypted).toBe(markdown);
  });

  it('rejects decryption when articleId mismatches', async () => {
    const envelope = await sealWithWebCrypto('260163438876037120', 'secret markdown');
    await expect(unsealArticleContent('999999999999999999', envelope)).rejects.toThrow();
  });

  it('rejects tampered ciphertext', async () => {
    const articleId = '260163438876037120';
    const envelope = await sealWithWebCrypto(articleId, 'original content');
    const tampered = base64ToBytes(envelope.cipher);
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;

    await expect(
      unsealArticleContent(articleId, { ...envelope, cipher: bytesToBase64(tampered) })
    ).rejects.toThrow();
  });
});
