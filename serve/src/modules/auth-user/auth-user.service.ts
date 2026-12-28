/**
 * @fileoverview 认证会话、个人中心与后台用户治理核心领域服务（AuthUserService）
 * @description
 *   安全与高并发设计要点：
 *   1. **恒定耗时防枚举登录**：账号不存在时依然执行 `bcrypt.compare(password, DUMMY_BCRYPT_HASH)`，
 *      消除计时侧信道差异，配合 `LoginSecurityService` 实施 IP + `uid:<id>` 阶梯式防暴破锁定；
 *   2. **RBAC 权限编码热点缓存**：`getRolePermissionCodes` 通过 `CacheService.getOrSet`（Single-Flight）缓存，
 *      避免每次 `/app/init` 与 `@Permissions` 鉴权重复连表查询 `role_routes` + `routes`；
 *   3. **短事务铁律**：SMTP 邮件发送与 GitHub 头像图床上传严格置于 PostgreSQL 事务外部，
 *      写库失败自动触发图床异步补偿清理。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { In, Not, type EntityManager, type FindOptionsWhere, type Repository } from 'typeorm';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import type { NormalizedUploadedFile } from '../../common/interceptors/file-upload.helper';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import type {
  AuthenticatedRequest,
  AuthUserClaims,
  EntityId,
  PaginatedResult,
  RoleCode,
  RoleLevel
} from '../../common/types';
import { clearCacheFiles, yyyymmddToDate } from '../../common/utils/file.util';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { RoleEntity, RoleRouteEntity, RouteEntity, UserEntity } from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { RedisService } from '../../database/redis/redis.service';
import { TransactionService } from '../../database/transaction.service';
import { AuthTokenService, type TokenCookieAdapter } from '../../infra/auth-token.service';
import { resolveEffectiveBanState } from '../../infra/ban-security.service';
import {
  LOGIN_MAX_ATTEMPTS,
  LoginSecurityService,
  resolveEffectiveLockState
} from '../../infra/login-security.service';
import { MailService, type VerificationMailScene } from '../../infra/mail.service';
import { StorageService } from '../../infra/storage.service';
import { ROLE_PERM_CACHE_PREFIX, RoleService } from '../role/role.module';
import { RouteService } from '../route/route.module';
import { SiteSettingService } from '../site-setting/site-setting.module';
import type {
  AdminListUsersQueryDto,
  AdminUpdateUserDto,
  LockUserDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  SendEmailCodeDto,
  UpdateMyEmailDto,
  UpdateMyPasswordDto,
  UpdateMyProfileDto
} from './dto/auth-user.dto';
import { FollowService } from './follow.service';

/** 恒定耗时虚拟 bcrypt 哈希，用于目标账号不存在时抵御计时侧信道枚举攻击 */
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const ROLE_PERM_CACHE_TTL_SEC = 300;

export interface FormattedUserWithRole {
  id: EntityId;
  username: string;
  email: string;
  password?: string;
  avatar: string | null;
  bio: string | null;
  githubUrl: string;
  giteeUrl: string;
  banned: boolean;
  bannedUntil: Date | string | null;
  banReason: string | null;
  isLocked: boolean;
  lockType: 'auto' | 'manual' | string | null;
  lockedUntil: Date | string | null;
  lockReason: string | null;
  failedLoginAttempts: number;
  roleId: EntityId;
  roleCode: RoleCode;
  roleName: string;
  dataScope: string;
  role: RoleLevel;
  lastLoginAt: Date | null;
  createdAt: Date;
  deletedAt?: Date | null;
}

/**
 * 纯函数：将带有 `roleInfo` 关联的 `UserEntity` 规范化为平面用户视图并动态计算有效禁言/锁定态
 */
export function formatUserWithRole(
  row: UserEntity | null | undefined
): FormattedUserWithRole | null {
  if (!row) return null;
  const roleInfo = row.roleInfo ?? null;
  const rawLevel = roleInfo ? Number(roleInfo.level) : 3;
  const roleLevel = ([1, 2, 3, 4].includes(rawLevel) ? rawLevel : 3) as RoleLevel;
  const banState = resolveEffectiveBanState(row);
  const lockState = resolveEffectiveLockState(row);

  return {
    id: String(row.id),
    username: row.username,
    email: row.email,
    password: row.password,
    avatar: row.avatar ?? null,
    bio: row.bio ?? null,
    githubUrl: row.githubUrl || '',
    giteeUrl: row.giteeUrl || '',
    banned: banState.banned,
    bannedUntil: banState.bannedUntil,
    banReason: banState.banReason,
    isLocked: lockState.isLocked,
    lockType: lockState.lockType,
    lockedUntil: lockState.lockedUntil,
    lockReason: lockState.lockReason,
    failedLoginAttempts: lockState.failedLoginAttempts,
    roleId: row.roleId ? String(row.roleId) : roleInfo ? String(roleInfo.id) : '3',
    roleCode: (roleInfo?.code || 'user') as RoleCode,
    roleName: roleInfo?.name || '普通用户',
    dataScope: roleInfo?.dataScope || 'SELF',
    role: roleLevel,
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt,
    deletedAt: row.deletedAt ?? null
  };
}

@Injectable()
export class AuthUserService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(RoleRouteEntity)
    private readonly roleRouteRepo: Repository<RoleRouteEntity>,
    @InjectRepository(RouteEntity)
    private readonly routeRepo: Repository<RouteEntity>,
    private readonly transactionService: TransactionService,
    private readonly redisService: RedisService,
    private readonly cacheService: CacheService,
    private readonly authTokenService: AuthTokenService,
    private readonly loginSecurityService: LoginSecurityService,
    private readonly mailService: MailService,
    private readonly storageService: StorageService,
    private readonly roleService: RoleService,
    private readonly routeService: RouteService,
    private readonly siteSettingService: SiteSettingService,
    private readonly followService: FollowService,
    private readonly eventBus: DomainEventBus,
    private readonly logger: AppLoggerService
  ) {}

  /**
   * 查询指定角色拥有的全部启用路由权限编码（带 Single-Flight 热点缓存）
   *
   * @param roleId 角色雪花 ID
   * @returns 去重后的 `permissionCode` 字符串数组
   */
  public getRolePermissionCodes = async (roleId?: EntityId | null): Promise<string[]> => {
    if (!roleId) return [];
    const rid = String(roleId);

    return this.cacheService.getOrSet(
      `${ROLE_PERM_CACHE_PREFIX}${rid}`,
      ROLE_PERM_CACHE_TTL_SEC,
      async () => {
        const links = await this.roleRouteRepo.find({
          select: ['routeId'],
          where: { roleId: rid }
        });
        const routeIds = links.map((l) => String(l.routeId));
        if (routeIds.length === 0) return [];

        const routes = await this.routeRepo.find({
          select: ['permissionCode'],
          where: {
            id: In(routeIds),
            isEnabled: true
          }
        });

        return Array.from(
          new Set(
            routes
              .map((r) => r.permissionCode)
              .filter((code): code is string => Boolean(code && code.trim()))
          )
        );
      }
    );
  };

  /**
   * 按主键 ID、用户名或邮箱查询单个用户信息（连表加载 RBAC 角色定义）
   */
  public getUserInfo = async (params: {
    id?: EntityId;
    username?: string;
    email?: string;
    paranoid?: boolean;
  }): Promise<FormattedUserWithRole | null> => {
    const whereOpt: FindOptionsWhere<UserEntity> = {};
    if (params.id) whereOpt.id = String(params.id);
    if (params.username) whereOpt.username = params.username;
    if (params.email) whereOpt.email = params.email;

    const row = await this.userRepo.findOne({
      where: whereOpt,
      relations: ['roleInfo'],
      withDeleted: params.paranoid === false
    });
    return formatUserWithRole(row);
  };

  /**
   * 创建新用户（默认绑定内置 `user` 角色 `roleId = '3'`，支持安全解构调用）
   */
  public createUser = async (params: {
    username: string;
    email: string;
    password: string;
    roleId?: EntityId;
  }): Promise<FormattedUserWithRole | null> => {
    const entity = this.userRepo.create({
      username: params.username,
      email: params.email,
      password: params.password,
      roleId: String(params.roleId ?? '3')
    });
    const saved = await this.userRepo.save(entity);
    return this.getUserInfo({ id: String(saved.id) });
  };

  /**
   * 获取原始数据库 `UserEntity`（供登录防暴破引擎直接访问锁字段与密码哈希）
   */
  private async findRawUserForLogin(params: {
    username?: string;
    email?: string;
  }): Promise<UserEntity | null> {
    const whereOpt: FindOptionsWhere<UserEntity> = params.username
      ? { username: params.username }
      : { email: params.email };

    return this.userRepo.findOne({
      where: whereOpt,
      relations: ['roleInfo']
    });
  }

  /**
   * 应用初始化聚合查询（`GET /api/v1/app/init`）：返回全站配置、当前用户完整状态与动态路由表
   */
  public async getAppInitPayload(userId: EntityId | null) {
    const siteConfig = await this.siteSettingService.getPublicSiteConfig();

    if (userId) {
      const res = await this.getUserInfo({ id: userId });
      if (!res) throw AppError.notFound('用户不存在');

      const [routes, permissions, stats] = await Promise.all([
        this.routeService.getRoutes({ roleId: res.roleId, roleCode: res.roleCode }),
        this.getRolePermissionCodes(res.roleId),
        this.followService.getUserStats(res.id)
      ]);

      return {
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
      };
    }

    const routes = await this.routeService.getRoutes({ roleCode: 'guest' });
    return {
      siteConfig,
      user: null,
      routes
    };
  }

  /**
   * 校验邮箱验证码是否与 Redis 中对应场景一致
   */
  private async assertValidEmailCode(
    email: string,
    code: string,
    scene: VerificationMailScene
  ): Promise<void> {
    const savedCode = await this.redisService.client.get(`verify:email:${scene}:${email}`);
    if (!savedCode || savedCode !== code) {
      throw AppError.business('验证码错误，请重新获取');
    }
  }

  /**
   * 发送 6 位密码学随机邮箱验证码（IP/邮箱小时限额 + 60 秒冷却 + 事务外 SMTP 投递）
   */
  public async sendEmailCode(dto: SendEmailCodeDto, ip: string): Promise<null> {
    const { email, type } = dto;
    const existing = await this.getUserInfo({ email, paranoid: false });
    if (type === 'register' && existing) {
      throw AppError.conflict('邮箱已被注册');
    }
    if (type === 'reset' && !existing) {
      throw AppError.business('该邮箱未注册账号');
    }

    const ipLimit = Number(process.env.IP_LIMIT) || 20;
    const emailLimit = Number(process.env.EMAIL_LIMIT) || 10;
    const expireMinutes = Number(process.env.EMAIL_CODE_EXPIRE) || 5;

    const ipKey = `email:send:ip:${type}:${ip}`;
    const emailKey = `email:send:email:${type}:${email}`;
    const lastSendKey = `rate:email:${type}:${email}`;
    const verifyKey = `verify:email:${type}:${email}`;

    const checkHourlyLimit = async (key: string, maxLimit: number): Promise<void> => {
      const current = Number.parseInt((await this.redisService.client.get(key)) || '0', 10);
      if (current >= maxLimit) {
        throw AppError.tooManyRequests('发送过于频繁，请稍后再试');
      }
      await this.redisService.atomicFixedWindowIncr(key, 3600);
    };

    await checkHourlyLimit(ipKey, ipLimit);
    await checkHourlyLimit(emailKey, emailLimit);

    const lastSend = await this.redisService.client.get(lastSendKey);
    if (lastSend) {
      throw AppError.tooManyRequests('发送过于频繁，请 60 秒后再试');
    }
    await this.redisService.client.set(lastSendKey, '1', { EX: 60 });

    const code = String(crypto.randomInt(100000, 1000000));
    try {
      await this.mailService.sendVerificationEmail(email, code, type);
    } catch (err: unknown) {
      this.logger.error(
        { err: err instanceof Error ? err.message : String(err), email, type },
        'send_verification_email_failed'
      );
      throw AppError.upstream('验证码邮件发送失败，请稍后重试');
    }

    await this.redisService.client.set(verifyKey, code, { EX: 60 * expireMinutes });
    return null;
  }

  /**
   * 用户注册并自动签发双 Token 建立登录态
   */
  public async register(
    dto: RegisterDto,
    cookieAdapter: TokenCookieAdapter,
    req: AuthenticatedRequest
  ) {
    const { username, email, code, password } = dto;

    const [dupUsername, dupEmail] = await Promise.all([
      this.getUserInfo({ username, paranoid: false }),
      this.getUserInfo({ email, paranoid: false })
    ]);
    if (dupUsername) throw AppError.conflict('用户名已存在');
    if (dupEmail) throw AppError.conflict('邮箱已被注册');

    await this.assertValidEmailCode(email, code, 'register');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const created = await this.createUser({ username, email, password: hashedPassword });
    if (!created) throw AppError.internal('创建用户失败');

    const userInfo = {
      userId: String(created.id),
      username,
      email,
      avatar: created.avatar || '',
      bio: created.bio || '',
      githubUrl: created.githubUrl || '',
      giteeUrl: created.giteeUrl || '',
      roleId: created.roleId,
      roleCode: created.roleCode,
      roleName: created.roleName,
      role: created.role,
      banned: Boolean(created.banned),
      bannedUntil: created.bannedUntil || null,
      banReason: created.banReason || null,
      createdAt: created.createdAt
    };

    const { accessToken } = await this.authTokenService.issueSessionTokens(cookieAdapter, userInfo);
    req.auditOperator = {
      userId: userInfo.userId,
      username: userInfo.username,
      role: userInfo.role
    };
    req.auditTargetId = userInfo.userId;

    await Promise.all([
      this.redisService.client.del(`verify:email:register:${email}`),
      this.redisService.client.del(`email:send:email:register:${email}`)
    ]);

    return { ...userInfo, accessToken };
  }

  /**
   * 账号密码登录（防暴力破解 + 恒定耗时密码校验 + 签发双 Token + 异步刷新最后登录时间）
   */
  public async login(
    dto: LoginDto,
    ip: string,
    cookieAdapter: TokenCookieAdapter,
    req: AuthenticatedRequest
  ) {
    const hasUsername = Boolean(dto.username);
    const hasEmail = Boolean(dto.email);
    if ((hasUsername && hasEmail) || (!hasUsername && !hasEmail)) {
      throw AppError.badRequest('请提供用户名或邮箱中的一项进行登录');
    }

    const identifier = (dto.username || dto.email || '').trim();
    const rawUser = await this.findRawUserForLogin({
      username: dto.username,
      email: dto.email
    });

    // 1. 登录前校验 IP 封禁、PostgreSQL 持久化锁定（含到期惰性解锁）与 Redis 自动锁
    await this.loginSecurityService.assertLoginAllowed({
      identifier,
      ip,
      user: rawUser
    });

    // 2. 无论账号是否存在均执行 bcrypt 比对，防止通过响应耗时枚举有效账号
    const matched = rawUser
      ? await bcrypt.compare(dto.password, rawUser.password)
      : (await bcrypt.compare(dto.password, DUMMY_BCRYPT_HASH), false);

    if (!rawUser || !matched) {
      const failInfo = await this.loginSecurityService.recordLoginFailure({
        identifier,
        ip,
        user: rawUser
      });
      if (failInfo.locked) {
        throw AppError.tooManyRequests(
          `连续登录失败次数过多，账号已自动锁定 ${failInfo.lockMinutes} 分钟，请稍后重试或联系管理员解锁`
        );
      }
      throw AppError.business(
        `账号或密码错误，还可尝试 ${failInfo.remainingAttempts} 次（连续失败 ${LOGIN_MAX_ATTEMPTS} 次将临时锁定）`
      );
    }

    // 3. 登录成功：清理失败计数与自动锁
    await this.loginSecurityService.clearLoginSecurityState({
      identifiers: [identifier, rawUser.username, rawUser.email],
      userId: String(rawUser.id),
      clearManualLock: false
    });

    const formatted = formatUserWithRole(rawUser)!;
    const userId = String(formatted.id);
    const userInfo = {
      userId,
      username: formatted.username,
      email: formatted.email,
      avatar: formatted.avatar || '',
      bio: formatted.bio || '',
      githubUrl: formatted.githubUrl || '',
      giteeUrl: formatted.giteeUrl || '',
      roleId: formatted.roleId,
      roleCode: formatted.roleCode,
      roleName: formatted.roleName,
      role: formatted.role,
      banned: Boolean(formatted.banned),
      bannedUntil: formatted.bannedUntil || null,
      banReason: formatted.banReason || null,
      createdAt: formatted.createdAt
    };

    const { accessToken } = await this.authTokenService.issueSessionTokens(cookieAdapter, userInfo);
    req.auditOperator = {
      userId,
      username: userInfo.username,
      role: userInfo.role
    };
    req.auditTargetId = userId;

    // 异步刷新最近登录时间与 IP，不阻塞主登录响应
    this.touchLastLogin(userId, ip).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), userId },
        'touch_last_login_failed'
      );
    });

    return { ...userInfo, accessToken };
  }

  /**
   * 轮换 RefreshToken 换取最新内存 AccessToken
   */
  public async refreshSession(cookieAdapter: TokenCookieAdapter) {
    return this.authTokenService.rotateRefreshToken(cookieAdapter, ({ id }) =>
      this.getUserInfo({ id })
    );
  }

  /**
   * 通过邮箱验证码重置密码并强制吊销该用户全端历史会话
   */
  public async resetPassword(dto: ResetPasswordDto, req: AuthenticatedRequest): Promise<null> {
    const { email, code, password } = dto;
    const existing = await this.getUserInfo({ email, paranoid: false });
    if (!existing || existing.deletedAt) {
      throw AppError.business('该邮箱未注册账号');
    }

    await this.assertValidEmailCode(email, code, 'reset');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const updated = await this.updateUser({ email, password: hashedPassword }, null);
    if (!updated) throw AppError.notFound('用户不存在');

    await Promise.all([
      this.redisService.client.del(`verify:email:reset:${email}`),
      this.redisService.client.del(`email:send:email:reset:${email}`)
    ]);

    req.auditOperator = {
      userId: String(existing.id),
      username: existing.username,
      role: existing.role
    };
    req.auditTargetId = String(existing.id);

    await Promise.all([
      this.authTokenService.revokeAllUserSessions(String(existing.id), {
        reason: 'passwordReset'
      }),
      this.loginSecurityService.clearLoginSecurityState({
        identifiers: [existing.username, existing.email],
        userId: String(existing.id),
        clearManualLock: false
      })
    ]);

    return null;
  }

  /**
   * 退出当前登录会话
   */
  public async logout(
    cookieAdapter: TokenCookieAdapter,
    userState?: AuthUserClaims | null
  ): Promise<null> {
    if (userState?.email) {
      await Promise.all([
        this.redisService.client.del(`verify:email:register:${userState.email}`),
        this.redisService.client.del(`email:send:email:register:${userState.email}`)
      ]);
    }
    await this.authTokenService.revokeCurrentSession(cookieAdapter, userState);
    return null;
  }

  /**
   * 更新用户记录（兼容外部传入事务 `EntityManager`）
   */
  public async updateUser(
    payload: {
      username?: string;
      email?: string;
      password?: string;
      avatar?: string;
      bio?: string | null;
      githubUrl?: string | null;
      giteeUrl?: string | null;
      banned?: boolean;
      bannedUntil?: string | Date | null;
      banReason?: string | null;
      roleId?: EntityId;
      lastLoginAt?: Date;
    },
    userId: EntityId | null,
    externalManager?: EntityManager
  ): Promise<boolean> {
    const repo = externalManager ? externalManager.getRepository(UserEntity) : this.userRepo;
    const whereOpt: FindOptionsWhere<UserEntity> = userId
      ? { id: String(userId) }
      : { email: String(payload.email || '') };

    const patch: Partial<UserEntity> = {};
    if (payload.username !== undefined) patch.username = payload.username;
    if (payload.email !== undefined) patch.email = payload.email;
    if (payload.password !== undefined) patch.password = payload.password;
    if (payload.avatar !== undefined) patch.avatar = payload.avatar;
    if (payload.bio !== undefined) patch.bio = payload.bio;
    if (payload.githubUrl !== undefined) patch.githubUrl = payload.githubUrl || null;
    if (payload.giteeUrl !== undefined) patch.giteeUrl = payload.giteeUrl || null;
    if (payload.roleId !== undefined) patch.roleId = String(payload.roleId);

    if (payload.banned !== undefined) {
      patch.banned = Boolean(payload.banned);
      if (!payload.banned) {
        patch.bannedUntil = null;
        patch.banReason = null;
      }
    }
    if (payload.banned !== false && payload.bannedUntil !== undefined) {
      patch.bannedUntil = payload.bannedUntil ? new Date(payload.bannedUntil) : null;
    }
    if (payload.banned !== false && payload.banReason !== undefined) {
      patch.banReason = payload.banReason ? String(payload.banReason).trim() : null;
    }
    if (payload.lastLoginAt !== undefined) patch.lastLoginAt = payload.lastLoginAt;

    if (Object.keys(patch).length === 0) return true;
    const res = await repo.update(whereOpt, patch);
    return (res.affected ?? 0) > 0;
  }

  /**
   * 刷新最近登录时间与登录 IP
   */
  public async touchLastLogin(userId: EntityId, ip: string): Promise<void> {
    await this.userRepo.update(
      { id: String(userId) },
      { lastLoginAt: new Date(), lastLoginIp: ip ? String(ip).slice(0, 64) : null }
    );
  }

  /**
   * 检查除目标用户外是否存在重名用户（含软删除记录）
   */
  public async checkUsername(username: string, excludeUserId: EntityId): Promise<boolean> {
    const dup = await this.userRepo.findOne({
      select: ['id'],
      where: { username, id: Not(String(excludeUserId)) },
      withDeleted: true
    });
    return Boolean(dup);
  }

  /**
   * 检查除目标用户外是否存在重复邮箱（含软删除记录）
   */
  public async checkEmail(email: string, excludeUserId: EntityId): Promise<boolean> {
    const dup = await this.userRepo.findOne({
      select: ['id'],
      where: { email, id: Not(String(excludeUserId)) },
      withDeleted: true
    });
    return Boolean(dup);
  }

  /**
   * 当前登录用户修改本人基础资料并同步轮换 Token
   */
  public async updateMyProfile(
    currentUser: AuthUserClaims,
    dto: UpdateMyProfileDto,
    cookieAdapter: TokenCookieAdapter
  ): Promise<{ accessToken: string }> {
    if (
      dto.username === undefined &&
      dto.bio === undefined &&
      dto.githubUrl === undefined &&
      dto.giteeUrl === undefined
    ) {
      throw AppError.badRequest('至少提供一项需要修改的个人资料字段');
    }

    const uid = String(currentUser.userId);
    await this.transactionService.runInTransaction(async (manager) => {
      if (dto.username) {
        const dup = await manager.getRepository(UserEntity).findOne({
          select: ['id'],
          where: { username: dto.username, id: Not(uid) },
          withDeleted: true
        });
        if (dup) throw AppError.conflict('用户名已存在');
      }

      const updated = await this.updateUser(
        {
          username: dto.username,
          bio: dto.bio,
          githubUrl: dto.githubUrl,
          giteeUrl: dto.giteeUrl
        },
        uid,
        manager
      );
      if (!updated) throw AppError.notFound('用户不存在');
    });

    const issued = await this.authTokenService.issueSessionTokens(cookieAdapter, {
      userId: uid,
      avatar: currentUser.avatar,
      username: dto.username ?? currentUser.username,
      email: currentUser.email,
      roleId: currentUser.roleId,
      roleCode: currentUser.roleCode,
      roleName: currentUser.roleName,
      role: currentUser.role,
      banned: currentUser.banned,
      sessionId: currentUser.sessionId
    });

    return { accessToken: issued.accessToken };
  }

  /**
   * 当前用户更新头像（图床上传置于事务外 -> 事务写库 -> 提交后异步清旧图 -> 轮换 Token）
   */
  public async updateMyAvatar(
    currentUser: AuthUserClaims,
    avatarFile: NormalizedUploadedFile | undefined,
    uploadedFilepaths: readonly string[],
    cookieAdapter: TokenCookieAdapter
  ): Promise<{ avatar: string; accessToken: string }> {
    if (!avatarFile) {
      throw AppError.badRequest('avatar 字段是必传参数');
    }

    const uid = String(currentUser.userId);
    const oldAvatar = currentUser.avatar;
    let avatarUrl = '';

    try {
      const fileBuffer = await fs.promises.readFile(avatarFile.filepath);
      try {
        const { cdnUrl } = await this.storageService.uploadImageToGitHub(
          fileBuffer,
          avatarFile.mimetype,
          'user'
        );
        if (!cdnUrl) throw new Error('Empty cdnUrl');
        avatarUrl = cdnUrl;
      } catch (uploadErr: unknown) {
        this.logger.error(
          { err: uploadErr instanceof Error ? uploadErr.message : String(uploadErr), userId: uid },
          'upload_avatar_upstream_failed'
        );
        throw AppError.upstream('头像上传服务暂不可用，请稍后重试');
      }

      await this.transactionService.runInTransaction(async (manager) => {
        const updated = await this.updateUser({ avatar: avatarUrl }, uid, manager);
        if (!updated) throw AppError.notFound('用户不存在');
      });

      if (oldAvatar && oldAvatar !== avatarUrl) {
        this.storageService.cleanupGitHubImageSafely(oldAvatar, 'cleanup_old_avatar');
      }

      const { accessToken } = await this.authTokenService.issueSessionTokens(cookieAdapter, {
        userId: uid,
        avatar: avatarUrl,
        username: currentUser.username,
        email: currentUser.email,
        roleId: currentUser.roleId,
        roleCode: currentUser.roleCode,
        roleName: currentUser.roleName,
        role: currentUser.role,
        banned: currentUser.banned,
        sessionId: currentUser.sessionId
      });

      return { avatar: avatarUrl, accessToken };
    } catch (err: unknown) {
      if (avatarUrl) {
        this.storageService.cleanupGitHubImageSafely(avatarUrl, 'rollback_new_avatar');
      }
      throw err;
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }

  /**
   * 修改当前用户登录密码并立即吊销所有旧会话强制重新登录
   */
  public async updateMyPassword(
    currentUser: AuthUserClaims,
    dto: UpdateMyPasswordDto,
    cookieAdapter: TokenCookieAdapter
  ): Promise<null> {
    const uid = String(currentUser.userId);
    const user = await this.getUserInfo({ id: uid });
    if (!user || !user.password) throw AppError.notFound('用户不存在');

    const match = await bcrypt.compare(dto.oldPassword, user.password);
    if (!match) throw AppError.business('原密码错误');

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(dto.newPassword, salt);
    const updated = await this.updateUser({ password: hashedPassword }, uid);
    if (!updated) throw AppError.internal('修改密码失败');

    this.authTokenService.clearRefreshCookie(cookieAdapter);
    await this.authTokenService.revokeAllUserSessions(uid, {
      jti: currentUser.jti,
      sessionId: currentUser.sessionId,
      reason: 'passwordChanged'
    });

    return null;
  }

  /**
   * 更换当前用户绑定邮箱
   */
  public async updateMyEmail(currentUser: AuthUserClaims, dto: UpdateMyEmailDto): Promise<null> {
    const uid = String(currentUser.userId);
    await this.assertValidEmailCode(dto.email, dto.code, 'update');

    const user = await this.getUserInfo({ id: uid });
    if (!user || !user.password) throw AppError.notFound('用户不存在');

    const emailOccupied = await this.checkEmail(dto.email, uid);
    if (emailOccupied) throw AppError.conflict('邮箱已被注册');

    const match = await bcrypt.compare(dto.password, user.password);
    if (!match) throw AppError.business('登录密码错误');

    const updated = await this.updateUser({ email: dto.email }, uid);
    if (!updated) throw AppError.internal('更换绑定邮箱失败');

    await Promise.all([
      this.redisService.client.del(`verify:email:update:${dto.email}`),
      this.redisService.client.del(`email:send:email:update:${dto.email}`)
    ]);

    return null;
  }

  /**
   * 超管分页查询用户列表（排除当前操作者自身，连表加载角色并批量聚合创作/粉丝统计）
   */
  public async findUsers(
    query: AdminListUsersQueryDto,
    currentUserId: EntityId
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const pagination = parsePagination({ pageNum: query.pageNum, pageSize: query.pageSize });
    const qb = this.userRepo
      .createQueryBuilder('u')
      .withDeleted()
      .leftJoinAndMapOne('u.roleInfo', RoleEntity, 'role', 'role.id = u.role_id')
      .where('u.id != :currentUserId', { currentUserId: String(currentUserId) });

    if (query.username && query.username.trim()) {
      qb.andWhere('u.username ILIKE :username', {
        username: buildContainsLikePattern(query.username)
      });
    }
    if (query.roleId && query.roleId !== '0') {
      qb.andWhere('u.role_id = :roleId', { roleId: String(query.roleId) });
    }

    if (query.lockStatus === 'locked') {
      qb.andWhere('u.is_locked = TRUE AND (u.locked_until IS NULL OR u.locked_until > NOW())');
    } else if (query.lockStatus === 'normal') {
      qb.andWhere('(u.is_locked = FALSE OR u.locked_until <= NOW())');
    }

    if (query.isDeleted !== undefined) {
      if (Number(query.isDeleted) === 0) {
        qb.andWhere('u.deleted_at IS NULL');
      } else if (Number(query.isDeleted) === 1) {
        qb.andWhere('u.deleted_at IS NOT NULL');
      }
    }

    if (query.registerDate) {
      const [start, end] = String(query.registerDate).split(',');
      if (start && start.trim()) {
        qb.andWhere('u.created_at >= :startAt', { startAt: yyyymmddToDate(start.trim(), false) });
      }
      if (end && end.trim()) {
        qb.andWhere('u.created_at <= :endAt', { endAt: yyyymmddToDate(end.trim(), true) });
      }
    }

    qb.orderBy('u.createdAt', 'DESC')
      .addOrderBy('u.id', 'DESC')
      .skip(pagination.offset)
      .take(pagination.limit);

    const [rows, total] = await qb.getManyAndCount();
    const formattedList = rows
      .map((row) => {
        const formatted = formatUserWithRole(row);
        if (formatted) delete formatted.password;
        return formatted;
      })
      .filter((u): u is FormattedUserWithRole => Boolean(u));

    const statsMap = await this.followService.batchGetUserStats(formattedList.map((u) => u.id));

    return {
      total,
      list: formattedList.map((u) => ({
        ...u,
        ...(statsMap.get(u.id) || { articleCount: 0, followerCount: 0, followingCount: 0 })
      })),
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 超级管理员更新指定用户资料、角色与定时/永久禁言配置
   */
  public async adminUpdateUser(targetUserId: EntityId, dto: AdminUpdateUserDto): Promise<null> {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('必要字段为空');
    }

    const tid = String(targetUserId);
    await this.transactionService.runInTransaction(async (manager) => {
      const existing = await this.getUserInfo({ id: tid });
      if (!existing) throw AppError.notFound('用户不存在');

      if (dto.roleId !== undefined) {
        const targetRole = await this.roleService.getRole({ id: String(dto.roleId) });
        if (!targetRole) throw AppError.notFound('指定的角色不存在');
      }

      if (dto.username) {
        const duplicate = await this.checkUsername(dto.username, tid);
        if (duplicate) throw AppError.conflict('用户名已存在');
      }

      const updated = await this.updateUser(
        {
          username: dto.username,
          roleId: dto.roleId,
          banned: dto.banned,
          bannedUntil: dto.bannedUntil,
          banReason: dto.banReason,
          bio: dto.bio,
          githubUrl: dto.githubUrl,
          giteeUrl: dto.giteeUrl
        },
        tid,
        manager
      );
      if (!updated) throw AppError.internal('管理员更新用户失败');
    });

    return null;
  }

  /**
   * 超管软删除单个或批量用户（禁止删除自身；删除后写入 Redis 状态并强制断开在线 WS）
   */
  public async removeUsersByIds(ids: readonly EntityId[], operatorUserId: EntityId): Promise<null> {
    const normalizedIds = Array.from(new Set(ids.map(String)));
    const currentId = String(operatorUserId);

    if (normalizedIds.includes(currentId)) {
      throw AppError.conflict('不能删除当前登录账号');
    }

    const users = await this.userRepo.find({
      where: { id: In(normalizedIds) },
      withDeleted: true
    });
    if (users.length === 0) throw AppError.notFound('用户不存在');

    const activeUsers = users.filter((u) => !u.deletedAt);
    if (activeUsers.length === 0) {
      throw AppError.conflict('所选用户均已被删除');
    }

    const activeIds = activeUsers.map((u) => String(u.id));
    await this.userRepo.softDelete({ id: In(activeIds) });

    await Promise.all(
      activeIds.map(async (targetId) => {
        await this.redisService.client.del(`refresh_token:user:${targetId}`);
        await this.redisService.client.set(`user_status:${targetId}`, 'deleted');
        await this.eventBus.emitAndWait('auth.session.disconnect', {
          userId: targetId,
          sessionId: null,
          reason: 'userDeleted'
        });
      })
    );

    return null;
  }

  /**
   * 超管恢复单个或批量已软删除用户，并清除 Redis 删除态拦截键
   */
  public async restoreUsersByIds(ids: readonly EntityId[]): Promise<null> {
    const normalizedIds = Array.from(new Set(ids.map(String)));
    const users = await this.userRepo.find({
      where: { id: In(normalizedIds) },
      withDeleted: true
    });
    if (users.length === 0) throw AppError.notFound('用户不存在');

    const deletedUsers = users.filter((u) => Boolean(u.deletedAt));
    if (deletedUsers.length === 0) {
      throw AppError.conflict('所选用户均未被删除');
    }

    const delIds = deletedUsers.map((u) => String(u.id));
    await this.userRepo.restore({ id: In(delIds) });
    await Promise.all(delIds.map((id) => this.redisService.client.del(`user_status:${id}`)));

    return null;
  }

  /**
   * 超管手动锁定指定用户账户禁止登录，并立即全端强制踢下线
   */
  public async lockUser(targetUserId: EntityId, dto: LockUserDto, operatorUserId: EntityId) {
    const targetId = String(targetUserId);
    if (targetId === String(operatorUserId)) {
      throw AppError.business('不可锁定当前登录的超管账号');
    }

    const target = await this.getUserInfo({ id: targetId, paranoid: false });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }
    if (target.roleCode === 'super_admin' || Number(target.role) === 1) {
      throw AppError.forbidden('不可锁定超级管理员账号');
    }

    const lockedUntil = dto.lockedUntil || null;
    if (lockedUntil) {
      const untilMs = new Date(lockedUntil).getTime();
      if (!Number.isFinite(untilMs) || untilMs <= Date.now()) {
        throw AppError.badRequest('锁定到期时间必须晚于当前时间');
      }
    }

    const lockReason = dto.lockReason?.trim() || '管理员手动锁定禁止登录';
    const res = await this.userRepo.update(
      { id: targetId },
      {
        isLocked: true,
        lockType: 'manual',
        lockedUntil: lockedUntil ? new Date(lockedUntil) : null,
        lockReason
      }
    );
    if ((res.affected ?? 0) === 0) {
      throw AppError.notFound('目标用户不存在');
    }

    await Promise.all([
      this.loginSecurityService.syncUserLockCache(targetId, lockedUntil),
      this.authTokenService.revokeAllUserSessions(targetId, { reason: 'accountLocked' })
    ]);

    return {
      userId: targetId,
      isLocked: true,
      lockType: 'manual',
      lockedUntil,
      lockReason
    };
  }

  /**
   * 超管一键解除用户账户锁定（同时清除自动防暴破锁与管理员手动锁）
   */
  public async unlockUser(targetUserId: EntityId) {
    const targetId = String(targetUserId);
    const target = await this.getUserInfo({ id: targetId, paranoid: false });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }

    await this.userRepo.update(
      { id: targetId },
      {
        isLocked: false,
        lockType: null,
        lockedUntil: null,
        lockReason: null,
        failedLoginAttempts: 0
      }
    );

    await this.loginSecurityService.clearLoginSecurityState({
      identifiers: [target.username, target.email],
      userId: targetId,
      clearManualLock: true
    });

    return { userId: targetId, isLocked: false };
  }
}
