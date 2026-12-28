/**
 * @fileoverview 零 Storage 双 Token 认证与安全会话控制器（`/api/v1/auth/*`）
 */
import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  AuditLog,
  CurrentUser,
  OptionalAuth,
  Public,
  RateLimit,
  ResponseMessage
} from '../../common/decorators';
import type { AuthenticatedRequest, AuthUserClaims } from '../../common/types';
import { createExpressCookieAdapter } from '../../infra/auth-token.service';
import { DecryptPasswords, PasswordCryptoService } from '../../infra/password-crypto.service';
import { AuthUserService } from './auth-user.service';
import { LoginDto, RegisterDto, ResetPasswordDto, SendEmailCodeDto } from './dto/auth-user.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authUserService: AuthUserService,
    private readonly passwordCryptoService: PasswordCryptoService
  ) {}

  /** 获取密码传输层加密所需的 RSA-OAEP-256 公钥 */
  @Public()
  @Get('public-key')
  public getPublicKey() {
    return this.passwordCryptoService.getPublicKeyInfo();
  }

  /** 发送 6 位随机邮箱验证码 */
  @Public()
  @Post('email-codes')
  @RateLimit({ prefix: 'auth_email_code', windowSeconds: 60, max: 5 })
  @ResponseMessage('验证码已发送，请查收邮件')
  public async sendEmailCode(@Body() dto: SendEmailCodeDto, @Req() req: AuthenticatedRequest) {
    return this.authUserService.sendEmailCode(dto, req.ip || '');
  }

  /** 用户注册并自动签发双 Token */
  @Public()
  @Post('register')
  @RateLimit({ prefix: 'auth_strict', windowSeconds: 60, max: 15 })
  @AuditLog({
    module: 'auth',
    action: 'register',
    description: '用户注册',
    targetType: 'user'
  })
  @DecryptPasswords('password')
  @ResponseMessage('用户注册登录成功')
  public async register(
    @Body() dto: RegisterDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.register(dto, cookieAdapter, req);
  }

  /** 账号密码登录并签发双 Token */
  @Public()
  @Post('login')
  @RateLimit({ prefix: 'auth_strict', windowSeconds: 60, max: 15 })
  @AuditLog({
    module: 'auth',
    action: 'login',
    description: '用户登录',
    targetType: 'user'
  })
  @DecryptPasswords('password')
  @ResponseMessage('登录成功')
  public async login(
    @Body() dto: LoginDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.login(dto, req.ip || '', cookieAdapter, req);
  }

  /** 使用 HttpOnly RefreshToken Cookie 单次轮换内存 AccessToken */
  @Public()
  @Post('refresh')
  @RateLimit({ prefix: 'auth_refresh', windowSeconds: 60, max: 30 })
  @ResponseMessage('刷新登录态成功')
  public async refresh(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.refreshSession(cookieAdapter);
  }

  /** 通过邮箱验证码重置密码并吊销历史在线会话 */
  @Public()
  @Post('password-resets')
  @RateLimit({ prefix: 'auth_strict', windowSeconds: 60, max: 15 })
  @AuditLog({
    module: 'auth',
    action: 'reset_password',
    description: '通过邮箱验证码重置密码',
    targetType: 'user'
  })
  @DecryptPasswords('password')
  @ResponseMessage('密码重置成功')
  public async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: AuthenticatedRequest) {
    return this.authUserService.resetPassword(dto, req);
  }

  /** 退出当前登录会话（清理 Cookie、拉黑 jti 并通知 WS 下线） */
  @OptionalAuth()
  @Post('logout')
  @AuditLog({
    module: 'auth',
    action: 'logout',
    description: '退出登录',
    targetType: 'user'
  })
  @ResponseMessage('退出成功')
  public async logout(
    @CurrentUser() user: AuthUserClaims | null,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.logout(cookieAdapter, user);
  }
}
