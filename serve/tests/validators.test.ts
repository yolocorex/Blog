/**
 * @fileoverview 全站分领域 class-validator DTO 与 ValidationPipe 白名单防 IDOR 参数污染单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BatchIdsDto } from '../src/common/dto/common.dto';
import { createAppValidationPipe } from '../src/common/pipes/validation.pipe';
import {
  AdminListArticlesQueryDto,
  CreateArticleDto
} from '../src/modules/article/dto/article.dto';
import { AdminUpdateUserDto, UpdateMyProfileDto } from '../src/modules/auth-user/dto/auth-user.dto';
import { BatchToggleFavoriteDto } from '../src/modules/favorite/favorite.module';
import { validateDto } from './helpers/dto-test.helper';

describe('Domain DTO Validators & IDOR Whitelist Stripping', () => {
  const validSnowflake = '260053436530167808';

  it('validates user profile vs admin user update DTOs and strips injected userId/role (Mass Assignment Defense)', async () => {
    assert.equal(
      validateDto(UpdateMyProfileDto, { username: 'yolo_dev', bio: '全栈开发者' }).hasError,
      false
    );

    // 验证全局 ValidationPipe 自动剥离普通用户伪造的 userId 与 role 字段，且 forbidNonWhitelisted 模式下严格拦截
    assert.equal(
      validateDto(
        UpdateMyProfileDto,
        {
          userId: validSnowflake,
          role: 1,
          username: 'yolo_dev'
        },
        { forbidNonWhitelisted: true }
      ).hasError,
      true
    );

    const pipe = createAppValidationPipe();
    const transformed = (await pipe.transform(
      { userId: validSnowflake, role: 1, username: 'yolo_dev' },
      { type: 'body', metatype: UpdateMyProfileDto }
    )) as Record<string, unknown>;
    assert.equal('userId' in transformed, false);
    assert.equal('role' in transformed, false);
    assert.equal(transformed.username, 'yolo_dev');

    assert.equal(validateDto(AdminUpdateUserDto, { roleId: '2', banned: false }).hasError, false);
  });

  it('validates article create, filter, and calendar date range rules', () => {
    const validCreate = validateDto(CreateArticleDto, {
      title: '企业级架构改造实践',
      summary: '本文详细介绍全栈博客系统的雪花 ID 与双 Token 轮换架构升级实践。',
      content: '# Hello World',
      categoryId: validSnowflake,
      tagIds: [validSnowflake],
      status: 1,
      isTop: true
    });
    assert.equal(validCreate.hasError, false);

    // 倒置日期范围必须被拒绝
    const badRange = validateDto(AdminListArticlesQueryDto, {
      publishTimeRange: '20261231,20260101'
    });
    assert.equal(badRange.hasError, true);

    // 非法公历日期（如 2 月 30 日）必须被拒绝
    const invalidCalendar = validateDto(AdminListArticlesQueryDto, {
      publishTimeRange: '20260230,20260301'
    });
    assert.equal(invalidCalendar.hasError, true);
  });

  it('enforces Snowflake ID format and batch max limit (100)', () => {
    assert.equal(validateDto(BatchIdsDto, { ids: ['not-an-id'] }).hasError, true);
    assert.equal(validateDto(BatchIdsDto, { ids: [] }).hasError, true);

    const oversized = Array.from({ length: 101 }, (_, i) =>
      String(260053436530167800n + BigInt(i))
    );
    assert.equal(validateDto(BatchIdsDto, { ids: oversized }).hasError, true);

    assert.equal(
      validateDto(BatchToggleFavoriteDto, {
        articleIds: [validSnowflake],
        action: 'add'
      }).hasError,
      false
    );
  });
});
