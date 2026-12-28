/**
 * @fileoverview 全站外观主题色与文章审核开关配置模块（SiteSettingModule）
 * @description
 *   高频只读热点通过 `CacheService.getOrSet`（Single-Flight + TTL 抖动）缓存，
 *   超管更新配置后主动刷新缓存，保障千级并发首页初始化零数据库穿透。
 */
import { Body, Controller, Get, Injectable, Module, Put } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { In, type Repository } from 'typeorm';
import { AuditLog, CurrentUser, Public, ResponseMessage, Roles } from '../../common/decorators';
import { AppError } from '../../common/errors/app.error';
import type { EntityId } from '../../common/types';
import { SiteSettingEntity } from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';

export const VALID_THEME_ACCENTS = ['pine', 'amber', 'iris', 'ocean'] as const;
export type ThemeAccentPreset = (typeof VALID_THEME_ACCENTS)[number];

export const DEFAULT_THEME_ACCENT: ThemeAccentPreset = 'pine';
export const DEFAULT_ARTICLE_REVIEW_ENABLED = true;
const SITE_CONFIG_CACHE_KEY = 'site:settings:public';
const SITE_CONFIG_CACHE_TTL_SEC = 300;

export interface PublicSiteConfigVo {
  readonly themeAccent: ThemeAccentPreset;
  readonly articleReviewEnabled: boolean;
}

export class UpdateSiteSettingsDto {
  @IsOptional()
  @IsIn(VALID_THEME_ACCENTS, { message: '主题色必须是 pine / amber / iris / ocean 之一' })
  themeAccent?: ThemeAccentPreset;

  @IsOptional()
  @IsBoolean({ message: 'articleReviewEnabled 必须为布尔值' })
  articleReviewEnabled?: boolean;
}

@Injectable()
export class SiteSettingService {
  constructor(
    @InjectRepository(SiteSettingEntity)
    private readonly siteSettingRepo: Repository<SiteSettingEntity>,
    private readonly cacheService: CacheService
  ) {}

  /**
   * 获取全站公开外观与发文审核配置（优先命中 Single-Flight Redis 缓存）
   */
  public async getPublicSiteConfig(): Promise<PublicSiteConfigVo> {
    return this.cacheService.getOrSet(
      SITE_CONFIG_CACHE_KEY,
      SITE_CONFIG_CACHE_TTL_SEC,
      async () => {
        const rows = await this.siteSettingRepo.find({
          where: { settingKey: In(['theme_accent', 'article_review_enabled']) }
        });
        const map = new Map(rows.map((r) => [r.settingKey, r.settingValue]));

        const rawAccent = map.get('theme_accent') || DEFAULT_THEME_ACCENT;
        const themeAccent = (VALID_THEME_ACCENTS as readonly string[]).includes(rawAccent)
          ? (rawAccent as ThemeAccentPreset)
          : DEFAULT_THEME_ACCENT;

        const rawReview = map.get('article_review_enabled');
        const articleReviewEnabled =
          rawReview === undefined ? DEFAULT_ARTICLE_REVIEW_ENABLED : rawReview !== 'false';

        return { themeAccent, articleReviewEnabled };
      }
    );
  }

  /**
   * 判断当前是否开启非超管发文先审后发机制
   */
  public async isArticleReviewEnabled(): Promise<boolean> {
    const cfg = await this.getPublicSiteConfig();
    return Boolean(cfg.articleReviewEnabled);
  }

  /**
   * 超级管理员更新全站外观主色与审核开关，并同步失效旧缓存
   *
   * @throws {AppError} `40000` 未传入任何待更新配置项或主题色预设非法
   */
  public async updateSiteConfig(
    dto: UpdateSiteSettingsDto,
    operatorId?: EntityId | null
  ): Promise<PublicSiteConfigVo> {
    if (dto.themeAccent === undefined && dto.articleReviewEnabled === undefined) {
      throw AppError.badRequest('请至少传入一项需要更新的站点配置');
    }

    const current = await this.getPublicSiteConfig();
    const nextAccent = dto.themeAccent ?? current.themeAccent;
    const nextReviewEnabled =
      dto.articleReviewEnabled !== undefined
        ? Boolean(dto.articleReviewEnabled)
        : current.articleReviewEnabled;

    if (!(VALID_THEME_ACCENTS as readonly string[]).includes(nextAccent)) {
      throw AppError.badRequest('不支持的主题色预设');
    }

    const updatedBy = operatorId ? String(operatorId) : null;

    if (dto.themeAccent !== undefined) {
      await this.siteSettingRepo.upsert(
        {
          settingKey: 'theme_accent',
          settingValue: nextAccent,
          description: '全站主题主色预设（pine / amber / iris / ocean）',
          updatedBy
        },
        ['settingKey']
      );
    }

    if (dto.articleReviewEnabled !== undefined) {
      await this.siteSettingRepo.upsert(
        {
          settingKey: 'article_review_enabled',
          settingValue: nextReviewEnabled ? 'true' : 'false',
          description: '是否开启非超管用户发布/编辑文章先审后发机制（true / false）',
          updatedBy
        },
        ['settingKey']
      );
    }

    await this.cacheService.del(SITE_CONFIG_CACHE_KEY);
    return {
      themeAccent: nextAccent,
      articleReviewEnabled: nextReviewEnabled
    };
  }
}

@Controller()
export class SiteSettingController {
  constructor(private readonly siteSettingService: SiteSettingService) {}

  /** 公开读取全站外观与发文审核开关配置 */
  @Public()
  @Get('site/config')
  @ResponseMessage('获取站点配置成功')
  public async getPublicConfig(): Promise<PublicSiteConfigVo> {
    return this.siteSettingService.getPublicSiteConfig();
  }

  /** 仅超级管理员可更新全站配置 */
  @Put('admin/site-settings')
  @Roles('super_admin')
  @AuditLog({
    module: 'system',
    action: 'update_site_settings',
    description: '更新全站外观主题色配置',
    targetType: 'site_setting'
  })
  @ResponseMessage('全站配置已保存并生效')
  public async updateAdminConfig(
    @Body() dto: UpdateSiteSettingsDto,
    @CurrentUser('userId') operatorId?: EntityId
  ): Promise<PublicSiteConfigVo> {
    return this.siteSettingService.updateSiteConfig(dto, operatorId);
  }
}

@Module({
  controllers: [SiteSettingController],
  providers: [SiteSettingService],
  exports: [SiteSettingService]
})
export class SiteSettingModule {}
