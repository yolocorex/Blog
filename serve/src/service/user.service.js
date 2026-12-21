/*
 * @Description: 用户领域服务（RBAC role_id 关联 roles、64-bit 雪花 ID、安全分页上限）
 */
const { Op } = require('sequelize');

const { user: User, role: Role, roleRoute: RoleRoute, route: Route } = require('../model/index');
const { yyyymmddToDateTime } = require('../utils/index');
const { parsePagination } = require('../common/pagination');
const { AppError } = require('../common/AppError');
const followService = require('./follow.service');
const { resolveEffectiveLockState } = require('../infra/loginSecurity.service');

const ROLE_INCLUDE = {
  model: Role,
  as: 'roleInfo',
  attributes: ['id', 'code', 'name', 'level', 'dataScope']
};

/**
 * 纯函数解析用户当前有效禁言态（定时禁言到期后自动视为已解禁）
 */
function resolveEffectiveBanState(user, nowMs = Date.now()) {
  if (!user || !user.banned) {
    return { banned: false, bannedUntil: null, banReason: null, expired: false };
  }
  const untilRaw = user.bannedUntil || null;
  if (untilRaw) {
    const untilMs = new Date(untilRaw).getTime();
    if (Number.isFinite(untilMs) && untilMs <= nowMs) {
      return { banned: false, bannedUntil: null, banReason: null, expired: true };
    }
  }
  return {
    banned: true,
    bannedUntil: untilRaw,
    banReason: user.banReason || null,
    expired: false
  };
}

/**
 * 将 Sequelize 查询结果规范化为携带完整 RBAC 角色与有效禁言态的平面对象
 */
function formatUserWithRole(row) {
  if (!row) return null;
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
  const roleInfo = plain.roleInfo || null;
  const roleLevel = roleInfo ? Number(roleInfo.level) : 3;
  const banState = resolveEffectiveBanState(plain);
  const lockState = resolveEffectiveLockState(plain);
  return {
    ...plain,
    id: String(plain.id),
    githubUrl: plain.githubUrl || '',
    giteeUrl: plain.giteeUrl || '',
    banned: banState.banned,
    bannedUntil: banState.bannedUntil,
    banReason: banState.banReason,
    isLocked: lockState.isLocked,
    lockType: lockState.lockType,
    lockedUntil: lockState.lockedUntil,
    lockReason: lockState.lockReason,
    failedLoginAttempts: lockState.failedLoginAttempts,
    roleId: plain.roleId ? String(plain.roleId) : roleInfo ? String(roleInfo.id) : '3',
    roleCode: roleInfo?.code || 'user',
    roleName: roleInfo?.name || '普通用户',
    dataScope: roleInfo?.dataScope || 'SELF',
    role: roleLevel,
    roleInfo: undefined
  };
}

class UserService {
  /**
   * 查询指定角色拥有的全部非空权限编码（供 JWT 与 /app/init 返回）
   */
  async getRolePermissionCodes(roleId) {
    if (!roleId) return [];
    const links = await RoleRoute.findAll({
      attributes: ['routeId'],
      where: { roleId: String(roleId) }
    });
    const routeIds = links.map((l) => String(l.routeId));
    if (routeIds.length === 0) return [];

    const routes = await Route.findAll({
      attributes: ['permissionCode'],
      where: {
        id: { [Op.in]: routeIds },
        isEnabled: true,
        permissionCode: { [Op.ne]: null }
      }
    });
    return [...new Set(routes.map((r) => r.permissionCode).filter(Boolean))];
  }

  /**
   * 按 ID / 用户名 / 邮箱查询单个用户信息（连表带出角色定义）
   */
  async getUserInfo({ id, username, email, paranoid = true }) {
    const whereOpt = {};
    if (id) whereOpt.id = id;
    if (username) whereOpt.username = username;
    if (email) whereOpt.email = email;

    const res = await User.findOne({
      attributes: [
        'id',
        'username',
        'email',
        'password',
        'avatar',
        'bio',
        'githubUrl',
        'giteeUrl',
        'banned',
        'bannedUntil',
        'banReason',
        'isLocked',
        'lockType',
        'lockedUntil',
        'lockReason',
        'failedLoginAttempts',
        'roleId',
        'lastLoginAt',
        'createdAt'
      ],
      where: whereOpt,
      include: [ROLE_INCLUDE],
      paranoid
    });
    return formatUserWithRole(res);
  }

  /**
   * 创建新用户（默认绑定 user 角色 ID = '3'）
   */
  async createUser({ username, email, password, roleId = '3' }) {
    const res = await User.create({ username, password, email, roleId: String(roleId) });
    if (!res) return null;
    return userService.getUserInfo({ id: String(res.id) });
  }

  /**
   * 批量软删除用户
   */
  async removeUser(ids) {
    const res = await User.destroy({ where: { id: ids } });
    return res > 0;
  }

  /**
   * 实时校验用户是否处于有效禁言中（定时禁言已过期则惰性自动解禁，未过期或永久禁言抛出 403）
   */
  async assertUserNotBanned(userId, actionLabel = '执行该操作') {
    const row = await User.findByPk(String(userId), {
      attributes: ['id', 'banned', 'bannedUntil', 'banReason']
    });
    if (!row) return;
    const state = resolveEffectiveBanState(row.get({ plain: true }));
    if (state.expired) {
      await User.update(
        { banned: false, bannedUntil: null, banReason: null },
        { where: { id: String(userId) } }
      );
      return;
    }
    if (state.banned) {
      const untilText = state.bannedUntil
        ? `至 ${new Date(state.bannedUntil).toLocaleString('zh-CN', { hour12: false })}`
        : '（永久禁言）';
      const reasonText = state.banReason ? `，原因：${state.banReason}` : '';
      throw AppError.forbidden(`您的账号已被禁言${untilText}${reasonText}，暂时无法${actionLabel}`);
    }
  }

  /**
   * 更新用户信息（角色变更统一通过 roleId，支持社交链接与定时/永久禁言）
   */
  async updateUser(
    {
      username,
      email,
      password,
      avatar,
      bio,
      githubUrl,
      giteeUrl,
      banned,
      bannedUntil,
      banReason,
      roleId,
      lastLoginAt
    },
    userId,
    transaction
  ) {
    const whereOpt = userId ? { id: userId } : { email };

    const newUser = {};
    if (username !== undefined) newUser.username = username;
    if (email !== undefined) newUser.email = email;
    if (password !== undefined) newUser.password = password;
    if (avatar !== undefined) newUser.avatar = avatar;
    if (bio !== undefined) newUser.bio = bio;
    if (githubUrl !== undefined) newUser.githubUrl = githubUrl || null;
    if (giteeUrl !== undefined) newUser.giteeUrl = giteeUrl || null;
    if (roleId !== undefined) newUser.roleId = String(roleId);
    if (banned !== undefined) {
      newUser.banned = Boolean(banned);
      if (!banned) {
        newUser.bannedUntil = null;
        newUser.banReason = null;
      }
    }
    if (banned !== false && bannedUntil !== undefined) {
      newUser.bannedUntil = bannedUntil ? new Date(bannedUntil) : null;
    }
    if (banned !== false && banReason !== undefined) {
      newUser.banReason = banReason ? String(banReason).trim() : null;
    }
    if (lastLoginAt !== undefined) newUser.lastLoginAt = lastLoginAt;

    const res = await User.update(newUser, {
      where: whereOpt,
      ...(transaction ? { transaction, paranoid: false } : { paranoid: false })
    });

    return res[0] > 0;
  }

  /**
   * 登录成功后更新最近登录时间与登录 IP（非阻塞审计记录）
   */
  async touchLastLogin(userId, ip) {
    await User.update(
      { lastLoginAt: new Date(), lastLoginIp: ip ? String(ip).slice(0, 64) : null },
      { where: { id: userId } }
    );
  }

  /**
   * 管理员手动锁定用户账户（禁止登录）
   */
  async lockUserAccount(userId, { lockedUntil = null, lockReason = null } = {}) {
    const [affected] = await User.update(
      {
        isLocked: true,
        lockType: 'manual',
        lockedUntil: lockedUntil ? new Date(lockedUntil) : null,
        lockReason: lockReason ? String(lockReason).trim() : null
      },
      { where: { id: String(userId) }, paranoid: false }
    );
    return affected > 0;
  }

  /**
   * 管理员一键解除用户账户锁定（含自动锁与手动锁，并清零连续失败次数）
   */
  async unlockUserAccount(userId) {
    const [affected] = await User.update(
      {
        isLocked: false,
        lockType: null,
        lockedUntil: null,
        lockReason: null,
        failedLoginAttempts: 0
      },
      { where: { id: String(userId) }, paranoid: false }
    );
    return affected > 0;
  }

  /**
   * 超管分页查询用户列表（排除当前操作者自身，连表返回角色名称与编码）
   */
  async findUsers(
    { pageNum, pageSize, username, roleId, registerDate, isDeleted, lockStatus },
    currentUserId
  ) {
    const pagination = parsePagination({ pageNum, pageSize });
    const whereOpt = { id: { [Op.ne]: currentUserId } };

    if (username) whereOpt.username = { [Op.like]: `%${username}%` };
    if (roleId) whereOpt.roleId = String(roleId);

    if (lockStatus === 'locked') {
      const now = new Date();
      whereOpt.isLocked = true;
      whereOpt[Op.or] = [{ lockedUntil: null }, { lockedUntil: { [Op.gt]: now } }];
    } else if (lockStatus === 'normal') {
      const now = new Date();
      whereOpt[Op.or] = [{ isLocked: false }, { lockedUntil: { [Op.lte]: now } }];
    }

    if (Number(isDeleted) === 0) {
      whereOpt.deletedAt = null;
    } else if (Number(isDeleted) === 1) {
      whereOpt.deletedAt = { [Op.ne]: null };
    }

    if (registerDate) {
      const [start, end] = String(registerDate).split(',');
      if (start && end) {
        whereOpt.createdAt = {
          [Op.between]: [yyyymmddToDateTime(start.trim()), yyyymmddToDateTime(end.trim(), true)]
        };
      } else if (start) {
        whereOpt.createdAt = { [Op.gte]: yyyymmddToDateTime(start.trim()) };
      } else if (end) {
        whereOpt.createdAt = { [Op.lte]: yyyymmddToDateTime(end.trim(), true) };
      }
    }

    const { count, rows } = await User.findAndCountAll({
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ],
      limit: pagination.limit,
      offset: pagination.offset,
      where: whereOpt,
      attributes: [
        'id',
        'username',
        'banned',
        'bannedUntil',
        'banReason',
        'isLocked',
        'lockType',
        'lockedUntil',
        'lockReason',
        'failedLoginAttempts',
        'email',
        'roleId',
        'avatar',
        'bio',
        'githubUrl',
        'giteeUrl',
        'lastLoginAt',
        'createdAt',
        'deletedAt'
      ],
      include: [ROLE_INCLUDE],
      paranoid: false
    });

    const formattedList = rows.map(formatUserWithRole);
    const statsMap = await followService.batchGetUserStats(formattedList.map((u) => u.id));

    return {
      total: count,
      list: formattedList.map((u) => ({
        ...u,
        ...(statsMap.get(u.id) || { articleCount: 0, followerCount: 0, followingCount: 0 })
      })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 批量查询用户（含软删除记录）
   */
  async findAllWithDeleted(ids) {
    const rows = await User.findAll({
      where: { id: ids },
      include: [ROLE_INCLUDE],
      paranoid: false
    });
    return rows.map(formatUserWithRole);
  }

  /**
   * 批量恢复软删除用户
   */
  async restoreUser(ids) {
    return User.restore({ where: { id: ids } });
  }

  /**
   * 检查除目标用户外是否存在重名用户
   */
  async checkUsername(username, userId) {
    const res = await User.findOne({
      where: { id: { [Op.ne]: userId }, username },
      paranoid: false
    });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 检查除目标用户外是否存在重复邮箱
   */
  async checkEmail(email, userId) {
    const res = await User.findOne({
      where: { id: { [Op.ne]: userId }, email },
      paranoid: false
    });
    return res ? res.get({ plain: true }) : null;
  }
}

const userService = new UserService();
userService.resolveEffectiveBanState = resolveEffectiveBanState;

module.exports = userService;
