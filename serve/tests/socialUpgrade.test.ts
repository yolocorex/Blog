/**
 * @fileoverview 社交高并发游标、定时禁言/公告、文章 AES-256-GCM 传输信封与审核流单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sealArticleContent, unsealArticleContent } from '../src/infra/article-crypto.service';
import { resolveEffectiveBanState } from '../src/infra/ban-security.service';
import { CreateAnnouncementDto } from '../src/modules/announcement/announcement.module';
import { ReviewArticleDto } from '../src/modules/article/dto/article.dto';
import { AdminUpdateUserDto, UpdateMyProfileDto } from '../src/modules/auth-user/dto/auth-user.dto';
import { CreateCommentDto } from '../src/modules/comment/comment.module';
import { buildRecentDates } from '../src/modules/dashboard/dashboard.metrics';
import { ListDmMessagesQueryDto, SearchDmUsersQueryDto } from '../src/modules/dm/dm.module';
import { getUnreadSummaryCacheKey } from '../src/modules/notification/notification.module';
import { validateDto } from './helpers/dto-test.helper';

describe('Social High-Concurrency & Enterprise Announcement Upgrades', () => {
  it('validates DM user search and Snowflake beforeId cursor pagination DTOs', () => {
    assert.equal(
      validateDto(SearchDmUsersQueryDto, { keyword: 'Chen', limit: 10 }).hasError,
      false
    );

    assert.equal(
      validateDto(ListDmMessagesQueryDto, {
        beforeId: '260163438876037120',
        pageSize: 20
      }).hasError,
      false
    );

    assert.equal(
      validateDto(ListDmMessagesQueryDto, { beforeId: 'not-a-snowflake' }).hasError,
      true
    );
  });

  it('validates scheduled announcement startsAt / expiresAt ISO window', () => {
    const res = validateDto(CreateAnnouncementDto, {
      title: '系统例行维护',
      content: '## 维护窗口\n- 预计 10 分钟',
      level: 'important',
      displayMode: 'both',
      status: 1,
      startsAt: '2026-12-21T00:00:00.000Z',
      expiresAt: '2026-12-22T00:00:00.000Z'
    });
    assert.equal(res.hasError, false);
  });

  it('builds deterministic Redis unread summary cache keys', () => {
    assert.equal(
      getUnreadSummaryCacheKey('260163438876037120'),
      'unread:summary:260163438876037120'
    );
  });

  it('resolves permanent, active timed, and expired timed ban states accurately', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const perm = resolveEffectiveBanState(
      { banned: true, bannedUntil: null, banReason: '严重违规' },
      now
    );
    assert.equal(perm.banned, true);
    assert.equal(perm.bannedUntil, null);
    assert.equal(perm.expired, false);

    const activeTimed = resolveEffectiveBanState(
      { banned: true, bannedUntil: '2026-12-27T12:00:00.000Z', banReason: '禁言一周' },
      now
    );
    assert.equal(activeTimed.banned, true);
    assert.equal(activeTimed.expired, false);

    const expiredTimed = resolveEffectiveBanState(
      { banned: true, bannedUntil: '2026-12-19T12:00:00.000Z', banReason: '已过期' },
      now
    );
    assert.equal(expiredTimed.banned, false);
    assert.equal(expiredTimed.expired, true);
  });

  it('validates user social URLs, timed ban DTOs, and 7-day dashboard date axis', () => {
    const profileOk = validateDto(UpdateMyProfileDto, {
      bio: '全栈开发者',
      githubUrl: 'https://github.com/yolo',
      giteeUrl: 'https://gitee.com/yolo'
    });
    assert.equal(profileOk.hasError, false);

    const badUrl = validateDto(UpdateMyProfileDto, { githubUrl: 'javascript:alert(1)' });
    assert.equal(badUrl.hasError, true);

    const adminBanOk = validateDto(AdminUpdateUserDto, {
      banned: true,
      bannedUntil: '2026-12-27T12:00:00.000Z',
      banReason: '一周禁言'
    });
    assert.equal(adminBanOk.hasError, false);

    const dates = buildRecentDates(7);
    assert.equal(dates.length, 7);
    assert.match(dates[0]!, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('seals and unseals article content with per-request random AES-256-GCM envelopes', () => {
    const articleId = '260163438876037120';
    const markdown = '# 安全测试文章\n\n```ts\nconsole.log("protected");\n```\n正文内容 🎯';

    const env1 = sealArticleContent(articleId, markdown);
    const env2 = sealArticleContent(articleId, markdown);

    assert.equal(env1.v, 1);
    assert.equal(env1.alg, 'AES-256-GCM');
    assert.notEqual(env1.iv, env2.iv);
    assert.notEqual(env1.nonce, env2.nonce);
    assert.notEqual(env1.cipher, env2.cipher);
    assert.ok(!env1.cipher.includes('安全测试文章'));

    assert.equal(unsealArticleContent(articleId, env1), markdown);
    assert.equal(unsealArticleContent(articleId, env2), markdown);

    assert.throws(() => {
      unsealArticleContent('999999999999999999', env1);
    });

    const tamperedBuf = Buffer.from(env1.cipher, 'base64');
    tamperedBuf[0] = (tamperedBuf[0] ?? 0) ^ 0xff;
    assert.throws(() => {
      unsealArticleContent(articleId, {
        ...env1,
        cipher: tamperedBuf.toString('base64')
      });
    });
  });

  it('validates article review workflow and rich image/emoji comment DTOs', () => {
    assert.equal(validateDto(ReviewArticleDto, { action: 'approve' }).hasError, false);
    assert.equal(
      validateDto(ReviewArticleDto, { action: 'reject', remark: '标题与正文内容不符' }).hasError,
      false
    );
    assert.equal(validateDto(ReviewArticleDto, { action: 'reject', remark: '' }).hasError, true);

    assert.equal(
      validateDto(CreateCommentDto, {
        content: '',
        images: ['https://cdn.jsdelivr.net/gh/demo/repo@master/comment/a.png']
      }).hasError,
      false
    );
    assert.equal(validateDto(CreateCommentDto, { content: '   ', images: [] }).hasError, true);
    assert.equal(
      validateDto(CreateCommentDto, {
        content: 'test',
        images: [
          'https://a.com/1.png',
          'https://a.com/2.png',
          'https://a.com/3.png',
          'https://a.com/4.png'
        ]
      }).hasError,
      true
    );
  });
});
