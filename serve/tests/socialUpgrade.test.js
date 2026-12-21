const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  searchUsersQuerySchema,
  listMessagesQuerySchema
} = require('../src/validators/dm.validator');
const { createAnnouncementSchema } = require('../src/validators/announcement.validator');
const { reviewArticleSchema } = require('../src/validators/article.validator');
const { createCommentSchema } = require('../src/validators/comment.validator');
const {
  updateMyProfileSchema,
  adminUpdateUserSchema
} = require('../src/validators/user.validator');
const notificationService = require('../src/service/notification.service');
const userService = require('../src/service/user.service');
const dashboardService = require('../src/service/dashboard.service');
const articleCryptoService = require('../src/infra/articleCrypto.service');

describe('Social High-Concurrency & Enterprise Announcement Upgrades', () => {
  it('validates DM user search and Snowflake beforeId cursor pagination schemas', () => {
    const searchOk = searchUsersQuerySchema.validate({ keyword: 'Chen', limit: 10 });
    assert.equal(searchOk.error, undefined);

    const cursorOk = listMessagesQuerySchema.validate({
      beforeId: '260163438876037120',
      pageSize: 20
    });
    assert.equal(cursorOk.error, undefined);

    const badCursor = listMessagesQuerySchema.validate({ beforeId: 'not-a-snowflake' });
    assert.ok(badCursor.error);
  });

  it('validates scheduled announcement startsAt / expiresAt ISO window', () => {
    const res = createAnnouncementSchema.validate({
      title: '系统例行维护',
      content: '## 维护窗口\n- 预计 10 分钟',
      level: 'important',
      displayMode: 'both',
      status: 1,
      startsAt: '2026-12-21T00:00:00.000Z',
      expiresAt: '2026-12-22T00:00:00.000Z'
    });
    assert.equal(res.error, undefined);
  });

  it('builds deterministic Redis unread summary cache keys', () => {
    assert.equal(
      notificationService.getUnreadSummaryCacheKey('260163438876037120'),
      'unread:summary:260163438876037120'
    );
  });

  it('resolves permanent, active timed, and expired timed ban states accurately', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const perm = userService.resolveEffectiveBanState(
      { banned: true, bannedUntil: null, banReason: '严重违规' },
      now
    );
    assert.equal(perm.banned, true);
    assert.equal(perm.bannedUntil, null);
    assert.equal(perm.expired, false);

    const activeTimed = userService.resolveEffectiveBanState(
      { banned: true, bannedUntil: '2026-12-27T12:00:00.000Z', banReason: '禁言一周' },
      now
    );
    assert.equal(activeTimed.banned, true);
    assert.equal(activeTimed.expired, false);

    const expiredTimed = userService.resolveEffectiveBanState(
      { banned: true, bannedUntil: '2026-12-19T12:00:00.000Z', banReason: '已过期' },
      now
    );
    assert.equal(expiredTimed.banned, false);
    assert.equal(expiredTimed.expired, true);
  });

  it('validates user social URLs, timed ban schemas, and 7-day dashboard date axis', () => {
    const profileOk = updateMyProfileSchema.validate({
      bio: '全栈开发者',
      githubUrl: 'https://github.com/yolo',
      giteeUrl: 'https://gitee.com/yolo'
    });
    assert.equal(profileOk.error, undefined);

    const badUrl = updateMyProfileSchema.validate({ githubUrl: 'javascript:alert(1)' });
    assert.ok(badUrl.error);

    const adminBanOk = adminUpdateUserSchema.validate({
      banned: true,
      bannedUntil: '2026-12-27T12:00:00.000Z',
      banReason: '一周禁言'
    });
    assert.equal(adminBanOk.error, undefined);

    const dates = dashboardService.buildRecentDates(7);
    assert.equal(dates.length, 7);
    assert.match(dates[0], /^\d{4}-\d{2}-\d{2}$/);
  });

  it('seals and unseals article content with per-request random AES-256-GCM envelopes', () => {
    const articleId = '260163438876037120';
    const markdown = '# 安全测试文章\n\n```js\nconsole.log("protected");\n```\n正文内容 🎯';

    const env1 = articleCryptoService.sealArticleContent(articleId, markdown);
    const env2 = articleCryptoService.sealArticleContent(articleId, markdown);

    assert.equal(env1.v, 1);
    assert.equal(env1.alg, 'AES-256-GCM');
    assert.notEqual(env1.iv, env2.iv);
    assert.notEqual(env1.nonce, env2.nonce);
    assert.notEqual(env1.cipher, env2.cipher);
    assert.ok(!env1.cipher.includes('安全测试文章'));

    assert.equal(articleCryptoService.unsealArticleContent(articleId, env1), markdown);
    assert.equal(articleCryptoService.unsealArticleContent(articleId, env2), markdown);

    // Wrong articleId must fail GCM authentication
    assert.throws(() => {
      articleCryptoService.unsealArticleContent('999999999999999999', env1);
    });

    // Tampered ciphertext must fail GCM authentication
    const tamperedBuf = Buffer.from(env1.cipher, 'base64');
    tamperedBuf[0] ^= 0xff;
    assert.throws(() => {
      articleCryptoService.unsealArticleContent(articleId, {
        ...env1,
        cipher: tamperedBuf.toString('base64')
      });
    });
  });

  it('validates article review workflow and rich image/emoji comment schemas', () => {
    assert.equal(reviewArticleSchema.validate({ action: 'approve' }).error, undefined);
    assert.equal(
      reviewArticleSchema.validate({ action: 'reject', remark: '标题与正文内容不符' }).error,
      undefined
    );
    assert.ok(reviewArticleSchema.validate({ action: 'reject', remark: '' }).error);

    assert.equal(
      createCommentSchema.validate({
        content: '',
        images: ['https://cdn.jsdelivr.net/gh/demo/repo@master/comment/a.png']
      }).error,
      undefined
    );
    assert.ok(createCommentSchema.validate({ content: '   ', images: [] }).error);
    assert.ok(
      createCommentSchema.validate({
        content: 'test',
        images: [
          'https://a.com/1.png',
          'https://a.com/2.png',
          'https://a.com/3.png',
          'https://a.com/4.png'
        ]
      }).error
    );
  });
});
