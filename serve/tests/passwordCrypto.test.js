const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  ENVELOPE_PREFIX,
  ALGORITHM,
  getPublicKeyInfo,
  isEncryptedPayload,
  encryptPassword,
  decryptPassword,
  _resetKeyPairForTest
} = require('../src/infra/passwordCrypto.service');
const { decryptPasswordFields } = require('../src/middleware/user.middleware');
const userService = require('../src/service/user.service');
const { user: UserModel } = require('../src/model/index');

describe('passwordCrypto.service (RSA-OAEP-256)', () => {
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
      (err) =>
        err.isAppError === true && err.code === '40000' && err.data?.reason === 'STALE_PUBLIC_KEY'
    );
  });

  it('rejects tampered ciphertext and enforces required mode when enabled', () => {
    const info = getPublicKeyInfo();
    const tampered = `${ENVELOPE_PREFIX}${info.keyId}:not-valid-cipher-payload`;

    assert.throws(
      () => decryptPassword(tampered, { required: true }),
      (err) =>
        err.isAppError === true && err.code === '40000' && err.data?.reason === 'DECRYPT_FAILED'
    );

    assert.throws(
      () => decryptPassword('123456', { required: true }),
      (err) =>
        err.isAppError === true &&
        err.code === '40000' &&
        err.data?.reason === 'ENCRYPTION_REQUIRED'
    );

    assert.equal(decryptPassword('123456', { required: false }), '123456');
  });

  it('decryptPasswordFields middleware decrypts multiple password fields in place', async () => {
    const oldCipher = encryptPassword('OldPass123');
    const newCipher = encryptPassword('NewPass456');
    const ctx = {
      request: {
        body: {
          oldPassword: oldCipher,
          newPassword: newCipher
        }
      }
    };

    let nextCalled = false;
    await decryptPasswordFields(['oldPassword', 'newPassword'])(ctx, async () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(ctx.request.body.oldPassword, 'OldPass123');
    assert.equal(ctx.request.body.newPassword, 'NewPass456');
  });
});

describe('user.service createUser destructuring safety', () => {
  it('does not lose context when createUser is called as a destructured function', async () => {
    const { createUser } = userService;
    const origCreate = UserModel.create;
    const origGetUserInfo = userService.getUserInfo;

    try {
      UserModel.create = async () => ({ id: '998877665544332211' });
      userService.getUserInfo = async ({ id }) => ({ id, username: 'Chen', role: 3 });

      const result = await createUser({
        username: 'Chen',
        email: 'chen@example.com',
        password: 'hashed-password'
      });

      assert.equal(result.id, '998877665544332211');
      assert.equal(result.username, 'Chen');
    } finally {
      UserModel.create = origCreate;
      userService.getUserInfo = origGetUserInfo;
    }
  });
});
