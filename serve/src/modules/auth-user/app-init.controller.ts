/**
 * @fileoverview 应用初始化控制器（`GET /api/v1/app/init`）
 * @description
 *   单一职责拆分：将全站初始化（公开外观配置 + 可选登录态 + RBAC 动态路由树）从原 768 行单巨石控制器中独立拆分。
 */
import { Controller, Get } from '@nestjs/common';
import { CurrentUser, OptionalAuth } from '../../common/decorators';
import type { EntityId } from '../../common/types';
import { AuthUserService } from './auth-user.service';

@Controller('app')
export class AppInitController {
  constructor(private readonly authUserService: AuthUserService) {}

  /**
   * 前后台启动初始化接口（携带有效 AccessToken 返回当前用户与授权路由，未携带降级返回游客路由）
   */
  @OptionalAuth()
  @Get('init')
  public async appInit(@CurrentUser('userId') userId?: EntityId | null) {
    return this.authUserService.getAppInitPayload(userId ?? null);
  }
}
