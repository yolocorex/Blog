/*
 * @Description: 全站分领域 Joi 校验器单元测试（雪花 ID、日期范围、防 IDOR 字段拦截与批量上限）
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const validators = require('../src/validators');

describe('Domain Validators', () => {
  const validSnowflake = '260053436530167808';

  it('validates user profile vs admin user update schemas strictly', () => {
    assert.equal(
      validators.updateMyProfileSchema.validate({ username: 'yolo_dev', bio: '全栈开发者' }).error,
      undefined
    );
    // 普通用户资料更新严禁携带 userId 或 role
    assert.ok(
      validators.updateMyProfileSchema.validate({
        userId: validSnowflake,
        role: 1,
        username: 'yolo_dev'
      }).error
    );
    assert.equal(
      validators.adminUpdateUserSchema.validate({ roleId: '2', banned: false }).error,
      undefined
    );
  });

  it('validates article create, filter, and date range rules', () => {
    const validCreate = validators.createArticleSchema.validate({
      title: '企业级架构改造实践',
      summary: '本文详细介绍全栈博客系统的雪花 ID 与双 Token 轮换架构升级实践。',
      content: '# Hello World',
      categoryId: validSnowflake,
      tagIds: [validSnowflake],
      status: 1,
      isTop: true
    });
    assert.equal(validCreate.error, undefined);

    // 倒置日期范围必须被拒绝
    const badRange = validators.getPaginationArticlesSchema.validate({
      publishTimeRange: '20261231,20260101'
    });
    assert.ok(badRange.error);

    // 非法日历日期（如 2 月 30 日）必须被拒绝
    const invalidCalendar = validators.getPaginationArticlesSchema.validate({
      publishTimeRange: '20260230,20260301'
    });
    assert.ok(invalidCalendar.error);
  });

  it('enforces Snowflake ID format and batch max limit (100)', () => {
    assert.ok(validators.deleteArticlesSchema.validate({ ids: ['not-an-id'] }).error);
    assert.ok(validators.deleteArticlesSchema.validate({ ids: [] }).error);

    const oversized = Array.from({ length: 101 }, (_, i) =>
      String(260053436530167800n + BigInt(i))
    );
    assert.ok(validators.deleteArticlesSchema.validate({ ids: oversized }).error);

    assert.equal(
      validators.toggleArticleFavoriteSchema.validate({
        articleIds: [validSnowflake],
        action: 'add'
      }).error,
      undefined
    );
  });
});
