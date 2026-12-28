/**
 * @fileoverview 密码传输层 RSA-OAEP-256 非对称加解密服务与 createUser 解构安全单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Repository } from 'typeorm';
import { AppError } from '../src/common/errors/app.error';
import type { UserEntity } from '../src/database/entities';
import {
  _resetKeyPairForTest,
  ALGORITHM,
  decryptPassword,
  decryptPasswordFieldsInBody,
  encryptPassword,
  ENVELOPE_PREFIX,
  getPublicKeyInfo,
  isEncryptedPayload
} from '../src/infra/password-crypto.service';
import { AuthUserService } from '../src/modules/auth-user/auth-user.service';

describe('password-crypto.service (RSA-OAEP-256)', () => {
  it('generates RSA-OAEP-256 public key and performs round-trip encrypt/decrypt', () => {
    const info = getPublicKeyInfo();
    assert.equal(info.algorithm, ALGORITHM);
    assert.match(info.keyId, /^[0-9a-f]{16}$/);
    assert.ok(info.publicKey.includes('BEGIN PUBLIC KEY'));

    const plain = 'Abc@123456!#*';
    const cipher1 = encryptPassword(plain);
    const cipher2 = encryptPassword(plain);

    assert.ok(isEncryptedPayload(cipher1));
    assert.ok(cipher1.startsWith(`${ENVELOPE_PREFIX}${info.keyId}:`));
    assert.notEqual(cipher1, cipher2, 'OAEP 随机填充应确保相同明文生成不同密文');
    assert.equal(decryptPassword(cipher1, { required: true }), plain);
    assert.equal(decryptPassword(cipher2, { required: true }), plain);
  });

  it('rejects stale keyId after keypair rotation with STALE_PUBLIC_KEY', () => {
    const cipher = encryptPassword('123456');
    _resetKeyPairForTest();

    assert.throws(
      () => decryptPassword(cipher, { required: true }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === '40000' &&
        (err.data as { reason?: string })?.reason === 'STALE_PUBLIC_KEY'
    );
  });

  it('rejects tampered ciphertext and enforces required mode when enabled', () => {
    const info = getPublicKeyInfo();
    const tampered = `${ENVELOPE_PREFIX}${info.keyId}:not-valid-cipher-payload`;

    assert.throws(
      () => decryptPassword(tampered, { required: true }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === '40000' &&
        (err.data as { reason?: string })?.reason === 'DECRYPT_FAILED'
    );

    assert.throws(
      () => decryptPassword('123456', { required: true }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === '40000' &&
        (err.data as { reason?: string })?.reason === 'ENCRYPTION_REQUIRED'
    );

    assert.equal(decryptPassword('123456', { required: false }), '123456');
  });

  it('decryptPasswordFieldsInBody decrypts multiple password fields in place', () => {
    const body = {
      oldPassword: encryptPassword('OldPass123'),
      newPassword: encryptPassword('NewPass456')
    };

    decryptPasswordFieldsInBody(body, ['oldPassword', 'newPassword']);
    assert.equal(body.oldPassword, 'OldPass123');
    assert.equal(body.newPassword, 'NewPass456');
  });
});

describe('AuthUserService.createUser destructuring safety', () => {
  it('does not lose this context when createUser is called as a destructured function', async () => {
    const mockUserRepo = {
      create: (input: Partial<UserEntity>) => ({ id: '998877665544332211', ...input }),
      save: async (entity: Partial<UserEntity>) => entity,
      findOne: async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        username: 'Chen',
        email: 'chen@example.com',
        roleId: '3',
        banned: false,
        isLocked: false,
        failedLoginAttempts: 0,
        createdAt: new Date()
      })
    } as unknown as Repository<UserEntity>;

    const service = new AuthUserService(
      mockUserRepo,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never
    );

    const { createUser } = service;
    const result = await createUser({
      username: 'Chen',
      email: 'chen@example.com',
      password: 'hashed-password'
    });

    assert.ok(result);
    assert.equal(result.id, '998877665544332211');
    assert.equal(result.username, 'Chen');
  });
});
