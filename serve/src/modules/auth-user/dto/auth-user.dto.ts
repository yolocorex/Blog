/**
 * @fileoverview 认证会话、个人中心与后台用户管理强类型请求 DTO 定义
 * @description
 *   与前端 `web/src/api/services/auth` 及 `user` 契约完全一致，
 *   所有密码字段在前置 `@DecryptPasswords(...)` 拦截器完成 RSA-OAEP-256 解密后进入本 DTO 校验。
 */
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateIf
} from 'class-validator';
import {
  IsCompactDateRange,
  IsOptionalFilterId,
  IsSnowflakeId,
  PaginationQueryDto
} from '../../../common/dto/common.dto';
import type { EntityId } from '../../../common/types';
import type { VerificationMailScene } from '../../../infra/mail.service';

export const USERNAME_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9-_]{4,16}$/;

/** 发送邮箱验证码请求体 */
export class SendEmailCodeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string;

  @IsIn(['register', 'reset', 'update'], { message: 'type必须是register或reset或update' })
  type!: VerificationMailScene;
}

/** 用户注册请求体 */
export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '用户名不能为空' })
  @Matches(USERNAME_REGEX, {
    message: '用户名由中文、字母、横杠和下划线组成，长度4-16位'
  })
  username!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '验证码不能为空' })
  @Length(6, 6, { message: '验证码错误' })
  code!: string;

  @IsString({ message: '密码不能为空' })
  @IsNotEmpty({ message: '密码不能为空' })
  @Length(6, 64, { message: '密码长度需在 6 ~ 64 个字符之间' })
  password!: string;
}

/** 用户登录请求体（支持 `username` 或 `email` 二选一互斥登录） */
export class LoginDto {
  @ValidateIf((o: LoginDto) => !o.email || Boolean(o.username))
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(USERNAME_REGEX, {
    message: '用户名由中文、字母、横杠和下划线组成，长度4-16位'
  })
  username?: string;

  @ValidateIf((o: LoginDto) => !o.username || Boolean(o.email))
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string;

  @IsString({ message: '密码不能为空' })
  @IsNotEmpty({ message: '密码不能为空' })
  @MaxLength(128, { message: '密码长度不能超过 128 个字符' })
  password!: string;
}

/** 邮箱验证码重置密码请求体 */
export class ResetPasswordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '验证码不能为空' })
  @Length(6, 6, { message: '验证码错误' })
  code!: string;

  @IsString({ message: '密码不能为空' })
  @IsNotEmpty({ message: '密码不能为空' })
  @Length(6, 64, { message: '密码长度需在 6 ~ 64 个字符之间' })
  password!: string;
}

/** 当前登录用户更新个人资料请求体（物理隔离 roleId/banned，根绝水平与垂直越权 IDOR） */
export class UpdateMyProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(USERNAME_REGEX, {
    message: '用户名由中文、字母、横杠和下划线组成，长度4-16位'
  })
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255, { message: '个人简介最多 255 个字符' })
  bio?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'GitHub 地址必须是以 http:// 或 https:// 开头的有效链接' }
  )
  @MaxLength(255, { message: 'GitHub 地址最多 255 个字符' })
  githubUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Gitee 地址必须是以 http:// 或 https:// 开头的有效链接' }
  )
  @MaxLength(255, { message: 'Gitee 地址最多 255 个字符' })
  giteeUrl?: string | null;
}

/** 当前用户修改登录密码请求体 */
export class UpdateMyPasswordDto {
  @IsString({ message: 'oldPassword不能为空' })
  @IsNotEmpty({ message: 'oldPassword不能为空' })
  @MaxLength(128, { message: '密码长度不能超过 128 个字符' })
  oldPassword!: string;

  @IsString({ message: 'newPassword不能为空' })
  @IsNotEmpty({ message: 'newPassword不能为空' })
  @Length(6, 64, { message: '新密码长度需在 6 ~ 64 个字符之间' })
  newPassword!: string;
}

/** 当前用户换绑邮箱请求体 */
export class UpdateMyEmailDto {
  @IsString({ message: 'password不能为空' })
  @IsNotEmpty({ message: 'password不能为空' })
  @MaxLength(128, { message: '密码长度不能超过 128 个字符' })
  password!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '验证码不能为空' })
  @Length(6, 6, { message: '验证码错误' })
  code!: string;
}

/** 我的关注/粉丝分页查询 DTO */
export class ListFollowsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['following', 'followers'])
  type?: 'following' | 'followers' = 'following';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string = '';
}

/** 超级管理员更新用户资料、角色与禁言策略请求体 */
export class AdminUpdateUserDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(USERNAME_REGEX, {
    message: '用户名由中文、字母、横杠和下划线组成，长度4-16位'
  })
  username?: string;

  @IsOptional()
  @IsSnowflakeId({ message: '角色 ID 格式不合法' })
  roleId?: EntityId;

  @IsOptional()
  @IsBoolean({ message: 'banned 必须是布尔值' })
  banned?: boolean;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601({}, { message: '禁言到期时间格式必须为 ISO 日期时间' })
  bannedUntil?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255, { message: '禁言原因最多 255 个字符' })
  banReason?: string | null;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255)
  bio?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'GitHub 地址必须是以 http:// 或 https:// 开头的有效链接' }
  )
  @MaxLength(255)
  githubUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'Gitee 地址必须是以 http:// 或 https:// 开头的有效链接' }
  )
  @MaxLength(255)
  giteeUrl?: string | null;
}

/** 超级管理员手动锁定用户账户请求体 */
export class LockUserDto {
  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601({}, { message: '锁定到期时间格式必须为 ISO 日期时间' })
  lockedUntil?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_o, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255, { message: '锁定原因最多 255 个字符' })
  lockReason?: string | null;
}

/** 超级管理员分页查询用户列表查询参数 DTO */
export class AdminListUsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  username?: string;

  @IsOptional()
  @IsOptionalFilterId()
  roleId?: string;

  @IsOptional()
  @IsCompactDateRange('registerDate')
  registerDate?: string;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  isDeleted?: number;

  @IsOptional()
  @IsIn(['', 'all', 'locked', 'normal'])
  lockStatus?: '' | 'all' | 'locked' | 'normal';
}
