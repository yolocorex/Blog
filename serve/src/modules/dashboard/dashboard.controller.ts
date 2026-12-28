/**
 * @fileoverview 后台管理仪表盘统计控制器（`/api/v1/admin/dashboard/stats`）
 */
import { Controller, Get, Query } from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { CurrentUser, MinRoleLevel, ResponseMessage } from '../../common/decorators';
import type { AuthUserClaims } from '../../common/types';
import { DashboardService } from './dashboard.service';

export class DashboardStatsQueryDto {
  @IsOptional()
  @IsIn(['7d', '30d'])
  range?: '7d' | '30d' = '7d';

  @IsOptional()
  @IsIn(['all', 'self'])
  view?: 'all' | 'self' = 'all';

  @IsOptional()
  refresh?: string | boolean;
}

@Controller('admin/dashboard')
@MinRoleLevel(2)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  @ResponseMessage('获取统计数据成功')
  public async getStats(
    @CurrentUser() user: AuthUserClaims,
    @Query() query: DashboardStatsQueryDto
  ) {
    return this.dashboardService.getDashboardStats(user.userId, user, {
      range: query.range === '30d' ? '30d' : '7d',
      view: query.view === 'self' ? 'self' : 'all',
      refresh: query.refresh === '1' || query.refresh === 'true' || query.refresh === true
    });
  }
}
