/**
 * @fileoverview 后台仪表盘统计模块（DashboardModule）
 */
import { Module } from '@nestjs/common';
import { SiteSettingModule } from '../site-setting/site-setting.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [SiteSettingModule],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService]
})
export class DashboardModule {}
