/**
 * @fileoverview 认证会话、用户中心与关注关系聚合业务模块（AuthUserModule）
 */
import { Module } from '@nestjs/common';
import { RoleModule } from '../role/role.module';
import { RouteModule } from '../route/route.module';
import { SiteSettingModule } from '../site-setting/site-setting.module';
import { AppInitController } from './app-init.controller';
import { AuthUserService } from './auth-user.service';
import { AuthController } from './auth.controller';
import { FollowService } from './follow.service';
import { UserController } from './user.controller';

@Module({
  imports: [RoleModule, RouteModule, SiteSettingModule],
  controllers: [AppInitController, AuthController, UserController],
  providers: [AuthUserService, FollowService],
  exports: [AuthUserService, FollowService]
})
export class AuthUserModule {}
