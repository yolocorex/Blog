/*
 * @Description: 用户认证、个人中心与后台用户管理控制器（支持 64-bit 雪花 ID、托管事务与双 Token 会话轮换）
 */
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const { withTransaction } = require('../common/transaction');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

const {
  createUser,
  getUserInfo,
  removeUser,
  updateUser,
  touchLastLogin,
  findUsers,
  findAllWithDeleted,
  restoreUser,
  checkUsername,
  checkEmail,
  getRolePermissionCodes,
  lockUserAccount,
  unlockUserAccount
} = require('../service/user.service.js');

const { clearLoginSecurityState, syncUserLockCache } = require('../infra/loginSecurity.service.js');

const { getRoutes } = require('../service/route.service.js');
const { getRole } = require('../service/role.service.js');
const followService = require('../service/follow.service.js');
const siteSettingService = require('../service/siteSetting.service.js');

const { clearCacheFiles } = require('../utils/index.js');
const { sendVerificationEmail } = require('../infra/mail.service.js');
const { uploadImageToGitHub, cleanupGitHubImageSafely } = require('../infra/storage.service.js');
const {
  issueSessionTokens,
  rotateRefreshToken,
  revokeAllUserSessions,
  revokeCurrentSession,
  clearRefreshCookie
} = require('../infra/authToken.service.js');
const { getPublicKeyInfo } = require('../infra/passwordCrypto.service.js');
const { redisClient } = require('../db/redis.js');
const { disconnectWs } = require('../app/socket');

class UserController {
  /**
   * 获取前端密码加密传输所需的 RSA-OAEP-256 公钥
   */
  async getPublicKey(ctx) {
    ctx.ok(getPublicKeyInfo());
  }

  /**
   * 用户注册并自动建立登录态（内存 AccessToken + HttpOnly Refresh Cookie）
   */
  async register(ctx) {
    const { username, email, password } = ctx.request.body;
    const res = await createUser({ username, password, email });
    if (!res) throw new Error('Create user failed');

    const userInfo = {
      userId: String(res.id),
      username,
      email,
      avatar: res.avatar || '',
      bio: res.bio || '',
      githubUrl: res.githubUrl || '',
      giteeUrl: res.giteeUrl || '',
      roleId: res.roleId,
      roleCode: res.roleCode,
      roleName: res.roleName,
      role: res.role,
      banned: Boolean(res.banned),
      bannedUntil: res.bannedUntil || null,
      banReason: res.banReason || null,
      createdAt: res.createdAt
    };

    const { accessToken } = await issueSessionTokens(ctx, userInfo);
    ctx.state.auditOperator = {
      userId: userInfo.userId,
      username: userInfo.username,
      role: userInfo.role
    };

    await Promise.all([
      redisClient.del(`verify:email:register:${email}`),
      redisClient.del(`email:send:email:register:${email}`)
    ]);

    ctx.ok({ ...userInfo, accessToken }, '用户注册登录成功');
  }

  /**
   * 通过邮箱验证码重置密码，并吊销该用户所有历史在线会话
   */
  async resetPassword(ctx) {
    const { email, password } = ctx.request.body;
    const existingUser = await getUserInfo({ email });
    const res = await updateUser({ email, password }, null);
    if (!res) throw AppError.notFound('用户不存在');

    await Promise.all([
      redisClient.del(`verify:email:reset:${email}`),
      redisClient.del(`email:send:email:reset:${email}`)
    ]);

    if (existingUser?.id) {
      ctx.state.auditOperator = {
        userId: String(existingUser.id),
        username: existingUser.username,
        role: existingUser.role
      };
      await Promise.all([
        revokeAllUserSessions(String(existingUser.id), { reason: 'passwordReset' }),
        // 重置密码成功后自动解除防暴破临时锁定（保留管理员手动锁定）
        clearLoginSecurityState({
          identifiers: [existingUser.username, existingUser.email],
          userId: String(existingUser.id),
          clearManualLock: false
        })
      ]);
    }

    ctx.ok(null, '密码重置成功');
  }

  /**
   * 账号密码登录并签发双 Token（AccessToken 随 JSON 返回，RefreshToken 写入 HttpOnly Cookie）
   */
  async login(ctx) {
    const { username, email } = ctx.request.body;
    const res = ctx.state.loginUser || (await getUserInfo({ username, email }));
    if (!res) throw AppError.business('账号或密码错误');

    const userId = String(res.id);
    const userInfo = {
      userId,
      username: res.username,
      email: res.email,
      avatar: res.avatar || '',
      bio: res.bio || '',
      githubUrl: res.githubUrl || '',
      giteeUrl: res.giteeUrl || '',
      roleId: res.roleId,
      roleCode: res.roleCode,
      roleName: res.roleName,
      role: res.role,
      banned: Boolean(res.banned),
      bannedUntil: res.bannedUntil || null,
      banReason: res.banReason || null,
      createdAt: res.createdAt
    };

    const { accessToken } = await issueSessionTokens(ctx, userInfo);
    ctx.state.auditOperator = {
      userId,
      username: userInfo.username,
      role: userInfo.role
    };

    // 异步刷新最近登录时间，不阻塞主登录响应
    touchLastLogin(userId, ctx.request.ip || ctx.ip).catch((err) => {
      logger.warn({ err: err?.message, userId }, 'touch_last_login_failed');
    });

    ctx.ok({ ...userInfo, accessToken }, '登录成功');
  }

  /**
   * 使用 HttpOnly Cookie 中的 RefreshToken 轮换签发新双 Token（Rotation + 重放检测）
   */
  async refresh(ctx) {
    const result = await rotateRefreshToken(ctx, getUserInfo);
    ctx.ok(result, '刷新登录态成功');
  }

  /**
   * 发送 6 位密码学随机邮箱验证码（受 IP/邮箱小时限流与 60s 冷却保护）
   */
  async sendEmailCode(ctx) {
    const { email, type } = ctx.request.body;
    const ip = ctx.request.ip || ctx.ip;

    const { EMAIL_CODE_EXPIRE, EMAIL_LIMIT, IP_LIMIT } = process.env;
    const ipKey = `email:send:ip:${type}:${ip}`;
    const emailKey = `email:send:email:${type}:${email}`;
    const lastSendKey = `rate:email:${type}:${email}`;
    const verifyKey = `verify:email:${type}:${email}`;

    const checkLimit = async (key, limit) => {
      const count = parseInt((await redisClient.get(key)) || '0', 10);
      if (count >= Number(limit)) {
        throw AppError.tooManyRequests('发送过于频繁，请稍后再试');
      }

      const newCount = await redisClient.incr(key);
      if (newCount === 1) await redisClient.expire(key, 3600);
    };

    await checkLimit(ipKey, IP_LIMIT);
    await checkLimit(emailKey, EMAIL_LIMIT);

    const lastSend = await redisClient.get(lastSendKey);
    if (lastSend) {
      throw AppError.tooManyRequests('发送过于频繁，请 60 秒后再试');
    }
    await redisClient.set(lastSendKey, '1', { EX: 60 });

    const code = String(crypto.randomInt(100000, 1000000));

    try {
      await sendVerificationEmail(email, code, type);
    } catch (err) {
      logger.error({ err: err?.message, email, type }, 'send_verification_email_failed');
      throw AppError.upstream('验证码邮件发送失败，请稍后重试');
    }

    await redisClient.set(verifyKey, code, { EX: 60 * Number(EMAIL_CODE_EXPIRE || 5) });
    ctx.ok(null, '验证码已发送，请查收邮件');
  }

  /**
   * 内部共享逻辑：按 ID 列表软删除用户（禁止删除自身；删除后清会话并断开在线 WS）
   */
  async _removeUsersByIds(ctx, ids) {
    const normalizedIds = ids.map(String);
    const currentUserId = String(ctx.state.user.userId);

    if (normalizedIds.includes(currentUserId)) {
      throw AppError.conflict('不能删除当前登录账号');
    }

    const users = await findAllWithDeleted(normalizedIds);
    if (users.length === 0) throw AppError.notFound('用户不存在');

    const normalUsers = users.filter((u) => !u.deletedAt);
    if (normalUsers.length === 0) {
      throw AppError.conflict('所选用户均已被删除');
    }

    const normalUserIds = normalUsers.map((u) => String(u.id));
    const res = await removeUser(normalUserIds);
    if (!res) throw new Error('Remove user failed');

    await Promise.all(
      normalUserIds.map(async (targetId) => {
        await redisClient.del(`refresh_token:user:${targetId}`);
        await redisClient.set(`user_status:${targetId}`, 'deleted');
        await disconnectWs(targetId, null, 'userDeleted');
      })
    );

    ctx.ok(null, '用户删除成功');
  }

  /**
   * 超管删除单个用户（DELETE /api/v1/admin/users/:id）
   */
  async removeById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._removeUsersByIds(ctx, [String(id)]);
  }

  /**
   * 超管批量软删除用户（POST /api/v1/admin/users/batch-delete）
   */
  async remove(ctx) {
    const { ids } = ctx.request.body;
    return this._removeUsersByIds(ctx, ids);
  }

  /**
   * 当前登录用户修改本人基础资料（PATCH /api/v1/users/me/profile，严格锁定 Token 身份根绝 IDOR）
   */
  async updateMyProfile(ctx) {
    const { userId, avatar, username, email, roleId, roleCode, roleName, role, banned, sessionId } =
      ctx.state.user;
    const { username: nextUsername, bio, githubUrl, giteeUrl } = ctx.request.body;

    await withTransaction(async (transaction) => {
      if (nextUsername) {
        const duplicate = await checkUsername(nextUsername, userId);
        if (duplicate) throw AppError.conflict('用户名已存在');
      }

      const updated = await updateUser(
        { username: nextUsername, bio, githubUrl, giteeUrl },
        userId,
        transaction
      );
      if (!updated) throw AppError.notFound('用户不存在');
    });

    const issued = await issueSessionTokens(ctx, {
      userId: String(userId),
      avatar,
      username: nextUsername ?? username,
      email,
      roleId,
      roleCode,
      roleName,
      role,
      banned,
      sessionId
    });

    ctx.ok({ accessToken: issued.accessToken }, '修改成功');
  }

  /**
   * 超级管理员修改指定用户资料/角色/禁言状态（PATCH /api/v1/admin/users/:id）
   */
  async adminUpdateUser(ctx) {
    const { id: targetUserId } = ctx.params;
    if (!isValidEntityId(targetUserId)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const {
      username: nextUsername,
      roleId: nextRoleId,
      banned: nextBanned,
      bannedUntil: nextBannedUntil,
      banReason: nextBanReason,
      bio,
      githubUrl,
      giteeUrl
    } = ctx.request.body;

    await withTransaction(async (transaction) => {
      const existing = await getUserInfo({ id: targetUserId });
      if (!existing) throw AppError.notFound('用户不存在');

      if (nextRoleId !== undefined) {
        const targetRole = await getRole({ id: String(nextRoleId) });
        if (!targetRole) throw AppError.notFound('指定的角色不存在');
      }

      if (nextUsername) {
        const duplicate = await checkUsername(nextUsername, targetUserId);
        if (duplicate) throw AppError.conflict('用户名已存在');
      }

      const updated = await updateUser(
        {
          username: nextUsername,
          roleId: nextRoleId,
          banned: nextBanned,
          bannedUntil: nextBannedUntil,
          banReason: nextBanReason,
          bio,
          githubUrl,
          giteeUrl
        },
        targetUserId,
        transaction
      );
      if (!updated) throw new Error('Admin update user failed');
    });

    ctx.ok(null, '修改成功');
  }

  /**
   * 应用初始化接口：返回全站外观配置、当前登录用户信息（含创作与粉丝统计、RBAC 权限编码）及动态路由表
   */
  async appInit(ctx) {
    const userId = ctx.state.user?.userId || null;
    const siteConfig = await siteSettingService.getPublicSiteConfig();

    if (userId) {
      const res = await getUserInfo({ id: userId });
      if (!res) throw AppError.notFound('用户不存在');

      const [routes, permissions, stats] = await Promise.all([
        getRoutes({ roleId: res.roleId, roleCode: res.roleCode }),
        getRolePermissionCodes(res.roleId),
        followService.getUserStats(String(res.id))
      ]);
      ctx.ok({
        siteConfig,
        user: {
          userId: String(res.id),
          username: res.username,
          email: res.email,
          roleId: res.roleId,
          roleCode: res.roleCode,
          roleName: res.roleName,
          role: res.role,
          permissions,
          banned: Boolean(res.banned),
          bannedUntil: res.bannedUntil || null,
          banReason: res.banReason || null,
          avatar: res.avatar || '',
          bio: res.bio || '',
          githubUrl: res.githubUrl || '',
          giteeUrl: res.giteeUrl || '',
          ...stats,
          lastLoginAt: res.lastLoginAt || null,
          createdAt: res.createdAt
        },
        routes
      });
    } else {
      const routes = await getRoutes({ roleCode: 'guest' });
      ctx.ok({
        siteConfig,
        user: null,
        routes
      });
    }
  }

  /**
   * 获取指定用户的公开资料卡片（供评论区头像点击查看资料、关注与发私信）
   */
  async getUserCard(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('用户 ID 格式不合法');
    }
    const data = await followService.getUserPublicCard(id, ctx.state.user?.userId || null);
    ctx.ok(data, '获取用户资料成功');
  }

  /**
   * 分页查询当前用户的「我的关注 / 我的粉丝」列表
   */
  async listMyFollows(ctx) {
    const data = await followService.listUserFollows(ctx.state.user.userId, ctx.query);
    ctx.ok(data, '获取关注列表成功');
  }

  /**
   * 关注指定用户
   */
  async followUser(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('用户 ID 格式不合法');
    }
    const data = await followService.followUser(ctx.state.user, id);
    ctx.ok(data, '关注成功');
  }

  /**
   * 取消关注指定用户
   */
  async unfollowUser(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('用户 ID 格式不合法');
    }
    const data = await followService.unfollowUser(ctx.state.user.userId, id);
    ctx.ok(data, '已取消关注');
  }

  /**
   * 超管分页查询用户列表（自动排除当前操作者自身）
   */
  async findAll(ctx) {
    const {
      pageNum = 1,
      pageSize = 10,
      username,
      roleId,
      registerDate,
      isDeleted,
      lockStatus
    } = ctx.query;
    const { userId } = ctx.state.user;
    const res = await findUsers(
      { pageNum, pageSize, username, roleId, registerDate, isDeleted, lockStatus },
      userId
    );
    ctx.ok(res);
  }

  /**
   * 超管手动锁定指定用户账户禁止登录，并立即全端强制踢下线（POST /api/v1/admin/users/:id/lock）
   */
  async lockUser(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    const targetId = String(id);
    if (targetId === String(ctx.state.user.userId)) {
      throw AppError.business('不可锁定当前登录的超管账号');
    }

    const target = await getUserInfo({ id: targetId, paranoid: false });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }
    if (target.roleCode === 'super_admin' || Number(target.role) === 1) {
      throw AppError.forbidden('不可锁定超级管理员账号');
    }

    const { lockedUntil = null, lockReason = '' } = ctx.request.body || {};
    if (lockedUntil) {
      const untilMs = new Date(lockedUntil).getTime();
      if (!Number.isFinite(untilMs) || untilMs <= Date.now()) {
        throw AppError.badRequest('锁定到期时间必须晚于当前时间');
      }
    }

    const updated = await lockUserAccount(targetId, {
      lockedUntil: lockedUntil || null,
      lockReason: lockReason || '管理员手动锁定禁止登录'
    });
    if (!updated) {
      throw AppError.notFound('目标用户不存在');
    }

    await Promise.all([
      syncUserLockCache(targetId, lockedUntil || null),
      revokeAllUserSessions(targetId, { reason: 'accountLocked' })
    ]);

    ctx.ok(
      {
        userId: targetId,
        isLocked: true,
        lockType: 'manual',
        lockedUntil: lockedUntil || null,
        lockReason: lockReason || '管理员手动锁定禁止登录'
      },
      '账号已锁定并强制下线'
    );
  }

  /**
   * 超管一键解除用户账户锁定（同时清除自动防暴破锁定与管理员手动锁定，POST /api/v1/admin/users/:id/unlock）
   */
  async unlockUser(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    const targetId = String(id);
    const target = await getUserInfo({ id: targetId, paranoid: false });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }

    await unlockUserAccount(targetId);
    await clearLoginSecurityState({
      identifiers: [target.username, target.email],
      userId: targetId,
      clearManualLock: true
    });

    ctx.ok({ userId: targetId, isLocked: false }, '已解除该账号锁定');
  }

  /**
   * 退出登录：清除 HttpOnly Refresh Cookie、拉黑当前 jti、删除 Redis 会话并断开 WS
   */
  async logout(ctx) {
    const userState = ctx.state.user;
    if (userState?.email) {
      await Promise.all([
        redisClient.del(`verify:email:register:${userState.email}`),
        redisClient.del(`email:send:email:register:${userState.email}`)
      ]);
    }

    await revokeCurrentSession(ctx, userState);
    ctx.ok(null, '退出成功');
  }

  /**
   * 更新当前登录用户头像（上传图床 -> 事务写库 -> 提交后再异步清理旧图 -> 轮换 Token）
   */
  async updateAvatar(ctx) {
    const { avatar } = ctx.request.files;
    const {
      userId,
      avatar: oldAvatar,
      username,
      email,
      roleId,
      roleCode,
      roleName,
      role,
      banned,
      sessionId
    } = ctx.state.user;
    let avatarUrl = '';

    try {
      const fileBuffer = await fs.promises.readFile(avatar.filepath);
      try {
        const { cdnUrl } = await uploadImageToGitHub(fileBuffer, avatar.mimetype, 'user');
        if (!cdnUrl) throw new Error('Empty cdnUrl');
        avatarUrl = cdnUrl;
      } catch (uploadErr) {
        logger.error({ err: uploadErr?.message, userId }, 'upload_avatar_upstream_failed');
        throw AppError.upstream('头像上传服务暂不可用，请稍后重试');
      }

      await withTransaction(async (transaction) => {
        const res = await updateUser({ avatar: avatarUrl }, userId, transaction);
        if (!res) throw AppError.notFound('用户不存在');
      });

      if (oldAvatar && oldAvatar !== avatarUrl) {
        cleanupGitHubImageSafely(oldAvatar, 'cleanup_old_avatar');
      }

      const { accessToken } = await issueSessionTokens(ctx, {
        userId: String(userId),
        avatar: avatarUrl,
        username,
        email,
        roleId,
        roleCode,
        roleName,
        role,
        banned,
        sessionId
      });

      ctx.ok({ avatar: avatarUrl, accessToken }, '修改成功');
    } catch (err) {
      if (avatarUrl) {
        cleanupGitHubImageSafely(avatarUrl, 'rollback_new_avatar');
      }
      throw err;
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }

  /**
   * 修改当前用户密码，并立即吊销所有旧会话强制重新登录
   */
  async updatePassword(ctx) {
    const { oldPassword, newPassword } = ctx.request.body;
    const { userId, jti, sessionId } = ctx.state.user;

    const user = await getUserInfo({ id: userId });
    if (!user) throw AppError.notFound('用户不存在');

    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) throw AppError.business('原密码错误');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    const res = await updateUser({ password: hashedPassword }, userId);
    if (!res) throw new Error('Update password failed');

    clearRefreshCookie(ctx);
    await revokeAllUserSessions(String(userId), { jti, sessionId, reason: 'passwordChanged' });

    ctx.ok(null, '密码修改成功，请重新登录');
  }

  /**
   * 更换当前用户绑定邮箱
   */
  async updateEmail(ctx) {
    const { email, password } = ctx.request.body;
    const { userId } = ctx.state.user;

    const user = await getUserInfo({ id: userId });
    if (!user) throw AppError.notFound('用户不存在');

    const userByEmail = await checkEmail(email, userId);
    if (userByEmail) throw AppError.conflict('邮箱已被注册');

    const match = await bcrypt.compare(password, user.password);
    if (!match) throw AppError.business('登录密码错误');

    const res = await updateUser({ email }, userId);
    if (!res) throw new Error('Update email failed');

    await Promise.all([
      redisClient.del(`verify:email:update:${email}`),
      redisClient.del(`email:send:email:update:${email}`)
    ]);

    ctx.ok(null, '修改成功');
  }

  /**
   * 内部共享逻辑：按 ID 列表恢复软删除用户并清理 Redis 删除态标记
   */
  async _restoreUsersByIds(ctx, ids) {
    const normalizedIds = ids.map(String);
    const users = await findAllWithDeleted(normalizedIds);
    if (users.length === 0) throw AppError.notFound('用户不存在');

    const deletedUsers = users.filter((u) => u.deletedAt);
    if (deletedUsers.length === 0) {
      throw AppError.conflict('所选用户均未被删除');
    }

    const delUserIds = deletedUsers.map((u) => String(u.id));
    const res = await restoreUser(delUserIds);
    if (res !== delUserIds.length) throw new Error('Restore user failed');

    await Promise.all(delUserIds.map((id) => redisClient.del(`user_status:${id}`)));

    ctx.ok(null, '用户恢复成功');
  }

  /**
   * 超管恢复单个软删除用户（POST /api/v1/admin/users/:id/restore）
   */
  async restoreById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }
    return this._restoreUsersByIds(ctx, [String(id)]);
  }

  /**
   * 超管批量恢复软删除用户（POST /api/v1/admin/users/batch-restore）
   */
  async restore(ctx) {
    const { ids } = ctx.request.body;
    return this._restoreUsersByIds(ctx, ids);
  }
}

const controller = new UserController();
[
  'getPublicKey',
  'register',
  'resetPassword',
  'login',
  'refresh',
  'sendEmailCode',
  'removeById',
  'remove',
  'updateMyProfile',
  'adminUpdateUser',
  'appInit',
  'getUserCard',
  'listMyFollows',
  'followUser',
  'unfollowUser',
  'findAll',
  'lockUser',
  'unlockUser',
  'logout',
  'updateAvatar',
  'updatePassword',
  'updateEmail',
  'restoreById',
  'restore'
].forEach((method) => {
  controller[method] = controller[method].bind(controller);
});

module.exports = controller;
