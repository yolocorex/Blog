/*
 * @Description: 用户注册、登录、邮箱验证码与资料权限校验中间件
 */
const bcrypt = require('bcryptjs');

const { getUserInfo } = require('../service/user.service');
const { redisClient } = require('../db/redis');
const { AppError } = require('../common/AppError');
const { decryptPassword } = require('../infra/passwordCrypto.service');
const {
  LOGIN_MAX_ATTEMPTS,
  assertLoginAllowed,
  recordLoginFailure,
  clearLoginSecurityState
} = require('../infra/loginSecurity.service');

/** 恒定耗时虚拟 bcrypt 哈希，用于账号不存在时防御计时侧信道枚举攻击 */
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

/**
 * 解密请求体中指定的密码类字段（支持 `enc:v1:<keyId>:<base64>` RSA-OAEP-256 密文信封）
 *
 * @param {string[]} [fields=['password']] 待解密的 body 字段名列表
 * @returns {import('koa').Middleware}
 */
const decryptPasswordFields = (fields = ['password']) => {
  return async (ctx, next) => {
    const body = ctx.request.body;
    if (body && typeof body === 'object') {
      for (const field of fields) {
        if (typeof body[field] === 'string' && body[field].length > 0) {
          body[field] = decryptPassword(body[field]);
        }
      }
    }
    await next();
  };
};

/**
 * 校验用户名唯一性（包含已软删除用户，防止复用占用）
 */
const verifyUser = async (ctx, next) => {
  const { username } = ctx.request.body;
  if (username) {
    const res = await getUserInfo({ username, paranoid: false });
    if (res) {
      throw AppError.conflict('用户名已存在');
    }
  }
  await next();
};

/**
 * 根据业务场景校验邮箱存在性（注册要求不存在，重置密码要求已存在）
 */
const verifyEmail = async (ctx, next) => {
  const { email, type } = ctx.request.body;
  const isRegister = ctx.path.includes('/register') || type === 'register';
  const isReset =
    ctx.path.includes('/password-resets') || ctx.path.includes('/reset') || type === 'reset';

  const res = await getUserInfo({ email, paranoid: false });

  if (isRegister && res) {
    throw AppError.conflict('邮箱已被注册');
  }

  if (isReset && !res) {
    throw AppError.business('该邮箱未注册账号');
  }

  await next();
};

/**
 * 校验 6 位邮箱验证码是否与 Redis 中对应业务类型的验证码一致
 */
const verifyEmailCode = async (ctx, next) => {
  const { email, code } = ctx.request.body;
  let type = '';
  if (ctx.path.includes('/register')) type = 'register';
  else if (ctx.path.includes('/password-resets') || ctx.path.includes('/reset')) type = 'reset';
  else if (ctx.path.includes('/users/me/email') || ctx.path.includes('/user/email')) {
    type = 'update';
  }

  const savedCode = await redisClient.get(`verify:email:${type}:${email}`);
  if (!savedCode || savedCode !== code) {
    throw AppError.business('验证码错误，请重新获取');
  }

  await next();
};

/**
 * 使用 bcrypt 对请求体中的明文密码加盐哈希
 */
const cryptPassword = async (ctx, next) => {
  const { password } = ctx.request.body;
  const salt = await bcrypt.genSalt(10);
  ctx.request.body.password = await bcrypt.hash(password, salt);
  await next();
};

/**
 * 校验登录凭据（防暴力破解 IP/账号锁定护栏 + 防枚举恒定耗时 bcrypt 比对 + 失败阶梯自动锁定）
 */
const verifyLogin = async (ctx, next) => {
  const { username, email, password } = ctx.request.body;
  const identifier = username || email;
  const ip = ctx.request.ip || ctx.ip;

  const res = username ? await getUserInfo({ username }) : await getUserInfo({ email });

  // 1. 登录前检查 IP 临时封禁、DB 持久化锁定与 Redis 自动锁定
  await assertLoginAllowed({ identifier, ip, user: res });

  // 2. 无论账号是否存在均执行 bcrypt 校验，防御计时侧信道枚举
  const matched = res
    ? await bcrypt.compare(password, res.password)
    : (await bcrypt.compare(password, DUMMY_BCRYPT_HASH), false);

  if (!res || !matched) {
    const failInfo = await recordLoginFailure({ identifier, ip, user: res });
    if (failInfo.locked) {
      throw AppError.tooManyRequests(
        `连续登录失败次数过多，账号已自动锁定 ${failInfo.lockMinutes} 分钟，请稍后重试或联系管理员解锁`
      );
    }
    throw AppError.business(
      `账号或密码错误，还可尝试 ${failInfo.remainingAttempts} 次（连续失败 ${LOGIN_MAX_ATTEMPTS} 次将临时锁定）`
    );
  }

  // 3. 登录校验通过：清理失败计数与自动锁，并将用户对象透传给 controller 避免二次查库
  await clearLoginSecurityState({
    identifiers: [identifier, res.username, res.email],
    userId: String(res.id),
    clearManualLock: false
  });
  ctx.state.loginUser = res;

  await next();
};

/**
 * 校验用户信息修改权限（防水平/垂直越权 IDOR，使用字符串比对兼容 64-bit 雪花 ID）
 */
const hadUpdatePermission = async (ctx, next) => {
  const { role, userId: currentUserId } = ctx.state.user;
  const { userId: targetUserId, role: newRole, banned } = ctx.request.body;

  if (role !== 1) {
    if (String(targetUserId) !== String(currentUserId)) {
      throw AppError.forbidden();
    }
    if (banned !== undefined || newRole !== undefined) {
      throw AppError.forbidden();
    }
  }

  await next();
};

module.exports = {
  decryptPasswordFields,
  verifyUser,
  verifyEmail,
  verifyEmailCode,
  cryptPassword,
  verifyLogin,
  hadUpdatePermission
};
