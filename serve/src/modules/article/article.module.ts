/**
 * @fileoverview 文章领域业务模块（ArticleModule）
 */
import { Module } from '@nestjs/common';
import { SiteSettingModule } from '../site-setting/site-setting.module';
import { ArticleController } from './article.controller';
import { ArticleService } from './article.service';

@Module({
  imports: [SiteSettingModule],
  controllers: [ArticleController],
  providers: [ArticleService],
  exports: [ArticleService]
})
export class ArticleModule {}
