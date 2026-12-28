/**
 * @fileoverview 评论系统、站内通知、一对一私聊、系统公告与 NestJS 控制器元数据挂载单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PATH_METADATA } from '@nestjs/common/constants';
import { AppModule } from '../src/app.module';
import { AppError } from '../src/common/errors/app.error';
import {
  AnnouncementController,
  CreateAnnouncementDto
} from '../src/modules/announcement/announcement.module';
import { apiCatalog } from '../src/modules/api-docs/catalog';
import {
  canDeleteComment,
  canPinComment,
  CommentController,
  CreateCommentDto,
  PinCommentDto
} from '../src/modules/comment/comment.module';
import { canonicalUserPair, DmController, SendDmMessageDto } from '../src/modules/dm/dm.module';
import {
  NotificationController,
  shouldSkipSelfNotification
} from '../src/modules/notification/notification.module';
import { validateDto } from './helpers/dto-test.helper';

describe('Social Comments / Notifications / DM / Announcements', () => {
  it('enforces pin & delete permissions for article authors, admins, and commenters', () => {
    const admin = { userId: '10', roleCode: 'admin', role: 2 };
    const author = { userId: '20', roleCode: 'user', role: 3 };
    const commenter = { userId: '30', roleCode: 'user', role: 3 };
    const stranger = { userId: '40', roleCode: 'user', role: 3 };

    assert.equal(canPinComment(admin, '20'), true);
    assert.equal(canPinComment(author, '20'), true);
    assert.equal(canPinComment(commenter, '20'), false);

    assert.equal(canDeleteComment(commenter, '30', '20'), true);
    assert.equal(canDeleteComment(author, '30', '20'), true);
    assert.equal(canDeleteComment(stranger, '30', '20'), false);
  });

  it('orders Snowflake IDs canonically for 1-on-1 DM conversations and blocks self-DM', () => {
    const pair = canonicalUserPair('260053436530167999', '260053436530167100');
    assert.deepEqual(pair, {
      userLowId: '260053436530167100',
      userHighId: '260053436530167999'
    });

    assert.throws(
      () => canonicalUserPair('260053436530167100', '260053436530167100'),
      (err: unknown) => err instanceof AppError && err.code === '42200'
    );
  });

  it('skips self-notifications while allowing system and cross-user notifications', () => {
    assert.equal(shouldSkipSelfNotification('100', '100'), true);
    assert.equal(shouldSkipSelfNotification('100', '200'), false);
    assert.equal(shouldSkipSelfNotification(null, '200'), false);
  });

  it('validates comment, DM, and announcement DTOs and registers catalog entries', () => {
    assert.equal(validateDto(CreateCommentDto, { content: '写得非常清晰！' }).hasError, false);
    assert.equal(validateDto(CreateCommentDto, { content: '   ' }).hasError, true);
    assert.equal(validateDto(PinCommentDto, { isTop: true }).hasError, false);
    assert.equal(
      validateDto(SendDmMessageDto, { content: '你好，请问文章里的配置怎么用？' }).hasError,
      false
    );

    const okAnn = validateDto(CreateAnnouncementDto, {
      title: '系统升级通知',
      content: '今晚 23:00 进行例行维护',
      level: 'important',
      displayMode: 'both',
      status: 1
    });
    assert.equal(okAnn.hasError, false);

    assert.ok(apiCatalog.some((e) => e.id === 'comment-article-list'));
    assert.ok(apiCatalog.some((e) => e.id === 'notification-unread-summary'));
    assert.ok(apiCatalog.some((e) => e.id === 'dm-message-send'));
    assert.ok(apiCatalog.some((e) => e.id === 'announcement-active'));
  });

  it('registers AppModule and social NestJS controllers with expected route metadata', () => {
    assert.ok(AppModule);
    assert.equal(Reflect.getMetadata(PATH_METADATA, NotificationController), 'notifications');
    assert.equal(Reflect.getMetadata(PATH_METADATA, DmController), 'dm');
    assert.equal(
      Reflect.getMetadata(PATH_METADATA, CommentController.prototype.listArticleComments),
      'articles/:articleId/comments'
    );
    assert.equal(
      Reflect.getMetadata(PATH_METADATA, AnnouncementController.prototype.active),
      'announcements/active'
    );
  });
});
