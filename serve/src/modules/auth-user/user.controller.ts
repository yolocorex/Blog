/**
 * @fileoverview 个人中心、公开资料卡/关注关系与超管用户治理控制器（`/api/v1/users/*` & `/api/v1/admin/users/*`）
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AuditLog,
  CurrentUser,
  MinRoleLevel,
  OptionalAuth,
  ResponseMessage
} from '../../common/decorators';
import { BatchIdsDto } from '../../common/dto/common.dto';
import {
  UploadFiles,
  type NormalizedUploadedFile,
  type RequestWithUploadedFiles
} from '../../common/interceptors/file-upload.helper';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthenticatedRequest, AuthUserClaims, EntityId } from '../../common/types';
import { createExpressCookieAdapter } from '../../infra/auth-token.service';
import { DecryptPasswords } from '../../infra/password-crypto.service';
import { AuthUserService } from './auth-user.service';
import {
  AdminListUsersQueryDto,
  AdminUpdateUserDto,
  ListFollowsQueryDto,
  LockUserDto,
  UpdateMyEmailDto,
  UpdateMyPasswordDto,
  UpdateMyProfileDto
} from './dto/auth-user.dto';
import { FollowService } from './follow.service';

const AVATAR_MIME_WHITELIST = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'] as const;

@Controller()
export class UserController {
  constructor(
    private readonly authUserService: AuthUserService,
    private readonly followService: FollowService
  ) {}

  // ======================== 1. 当前用户中心与关注/资料卡 ========================

  @Get('users/me/follows')
  @ResponseMessage('获取关注列表成功')
  public async listMyFollows(
    @CurrentUser('userId') userId: EntityId,
    @Query() query: ListFollowsQueryDto
  ) {
    return this.followService.listUserFollows(userId, query);
  }

  @OptionalAuth()
  @Get('users/:id/card')
  @ResponseMessage('获取用户资料成功')
  public async getUserCard(
    @Param('id', new SnowflakeIdPipe('用户 ID')) id: EntityId,
    @CurrentUser('userId') viewerId?: EntityId | null
  ) {
    return this.followService.getUserPublicCard(id, viewerId ?? null);
  }

  @Post('users/:id/follow')
  @ResponseMessage('关注成功')
  public async followUser(
    @Param('id', new SnowflakeIdPipe('用户 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.followService.followUser(user, id);
  }

  @Delete('users/:id/follow')
  @ResponseMessage('已取消关注')
  public async unfollowUser(
    @Param('id', new SnowflakeIdPipe('用户 ID')) id: EntityId,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.followService.unfollowUser(userId, id);
  }

  @Patch('users/me/profile')
  @AuditLog({
    module: 'user',
    action: 'update_profile',
    description: '修改个人资料',
    targetType: 'user'
  })
  @ResponseMessage('修改成功')
  public async updateMyProfile(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: UpdateMyProfileDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    req.auditTargetId = String(user.userId);
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.updateMyProfile(user, dto, cookieAdapter);
  }

  @Post('users/me/avatar')
  @AuditLog({
    module: 'user',
    action: 'update_avatar',
    description: '更新个人头像',
    targetType: 'user'
  })
  @UploadFiles({ avatar: { type: AVATAR_MIME_WHITELIST, require: true } }, 2)
  @ResponseMessage('修改成功')
  public async updateAvatar(
    @CurrentUser() user: AuthUserClaims,
    @Req() req: RequestWithUploadedFiles,
    @Res({ passthrough: true }) res: Response
  ) {
    req.auditTargetId = String(user.userId);
    const avatarFile = req.uploadedFiles?.avatar as NormalizedUploadedFile | undefined;
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.updateMyAvatar(
      user,
      avatarFile,
      req.uploadedFilepaths || [],
      cookieAdapter
    );
  }

  @Put('users/me/password')
  @AuditLog({
    module: 'user',
    action: 'update_password',
    description: '修改个人登录密码',
    targetType: 'user'
  })
  @DecryptPasswords('oldPassword', 'newPassword')
  @ResponseMessage('密码修改成功，请重新登录')
  public async updatePassword(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: UpdateMyPasswordDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    req.auditTargetId = String(user.userId);
    const cookieAdapter = createExpressCookieAdapter(req, res);
    return this.authUserService.updateMyPassword(user, dto, cookieAdapter);
  }

  @Put('users/me/email')
  @AuditLog({
    module: 'user',
    action: 'update_email',
    description: '更换个人绑定邮箱',
    targetType: 'user'
  })
  @DecryptPasswords('password')
  @ResponseMessage('修改成功')
  public async updateEmail(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: UpdateMyEmailDto,
    @Req() req: AuthenticatedRequest
  ) {
    req.auditTargetId = String(user.userId);
    return this.authUserService.updateMyEmail(user, dto);
  }

  // ======================== 2. 后台用户管理（超级管理员） ========================

  @Get('admin/users')
  @MinRoleLevel(1)
  public async findAll(
    @Query() query: AdminListUsersQueryDto,
    @CurrentUser('userId') currentUserId: EntityId
  ) {
    return this.authUserService.findUsers(query, currentUserId);
  }

  @Post('admin/users/batch-delete')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'batch_delete',
    description: '批量软删除用户',
    targetType: 'user'
  })
  @ResponseMessage('用户删除成功')
  public async batchRemove(
    @Body() dto: BatchIdsDto,
    @CurrentUser('userId') currentUserId: EntityId
  ) {
    return this.authUserService.removeUsersByIds(dto.ids, currentUserId);
  }

  @Post('admin/users/batch-restore')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'batch_restore',
    description: '批量恢复已删除用户',
    targetType: 'user'
  })
  @ResponseMessage('用户恢复成功')
  public async batchRestore(@Body() dto: BatchIdsDto) {
    return this.authUserService.restoreUsersByIds(dto.ids);
  }

  @Patch('admin/users/:id')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'admin_update',
    description: '管理员更新用户资料或权限',
    targetType: 'user'
  })
  @ResponseMessage('修改成功')
  public async adminUpdateUser(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @Body() dto: AdminUpdateUserDto
  ) {
    return this.authUserService.adminUpdateUser(id, dto);
  }

  @Delete('admin/users/:id')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'delete',
    description: '软删除指定用户',
    targetType: 'user'
  })
  @ResponseMessage('用户删除成功')
  public async removeById(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @CurrentUser('userId') currentUserId: EntityId
  ) {
    return this.authUserService.removeUsersByIds([id], currentUserId);
  }

  @Post('admin/users/:id/lock')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'lock',
    description: '锁定用户账号禁止登录',
    targetType: 'user'
  })
  @ResponseMessage('账号已锁定并强制下线')
  public async lockUser(
    @Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId,
    @Body() dto: LockUserDto,
    @CurrentUser('userId') currentUserId: EntityId
  ) {
    return this.authUserService.lockUser(id, dto, currentUserId);
  }

  @Post('admin/users/:id/unlock')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'unlock',
    description: '解除用户账号锁定',
    targetType: 'user'
  })
  @ResponseMessage('已解除该账号锁定')
  public async unlockUser(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    return this.authUserService.unlockUser(id);
  }

  @Post('admin/users/:id/restore')
  @MinRoleLevel(1)
  @AuditLog({
    module: 'user',
    action: 'restore',
    description: '恢复指定已删除用户',
    targetType: 'user'
  })
  @ResponseMessage('用户恢复成功')
  public async restoreById(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    return this.authUserService.restoreUsersByIds([id]);
  }
}
