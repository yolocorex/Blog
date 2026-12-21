/*
 * @Description: Phase 7 评论系统、站内通知、一对一私聊与系统公告单元测试
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const commentService = require('../src/service/comment.service');
const notificationService = require('../src/service/notification.service');
const dmService = require('../src/service/dm.service');
const { createCommentSchema, pinCommentSchema } = require('../src/validators/comment.validator');
const { sendMessageSchema } = require('../src/validators/dm.validator');
const { createAnnouncementSchema } = require('../src/validators/announcement.validator');
const apiCatalog = require('../src/docs/apiCatalog');

describe('Phase 7 Comments / Notifications / DM / Announcements', () => {
  it('enforces pin & delete permissions for article authors, admins, and commenters', () => {
    const admin = { userId: '10', roleCode: 'admin', role: 2 };
    const author = { userId: '20', roleCode: 'user', role: 3 };
    const commenter = { userId: '30', roleCode: 'user', role: 3 };
    const stranger = { userId: '40', roleCode: 'user', role: 3 };

    assert.equal(commentService.canPinComment(admin, '20'), true);
    assert.equal(commentService.canPinComment(author, '20'), true);
    assert.equal(commentService.canPinComment(commenter, '20'), false);

    assert.equal(commentService.canDeleteComment(commenter, '30', '20'), true);
    assert.equal(commentService.canDeleteComment(author, '30', '20'), true);
    assert.equal(commentService.canDeleteComment(stranger, '30', '20'), false);
  });

  it('orders Snowflake IDs canonically for 1-on-1 DM conversations and blocks self-DM', () => {
    const pair = dmService.canonicalUserPair('260053436530167999', '260053436530167100');
    assert.deepEqual(pair, {
      userLowId: '260053436530167100',
      userHighId: '260053436530167999'
    });

    assert.throws(
      () => dmService.canonicalUserPair('260053436530167100', '260053436530167100'),
      (err) => err.code === '42200'
    );
  });

  it('skips self-notifications while allowing system and cross-user notifications', () => {
    assert.equal(notificationService.shouldSkipSelfNotification('100', '100'), true);
    assert.equal(notificationService.shouldSkipSelfNotification('100', '200'), false);
    assert.equal(notificationService.shouldSkipSelfNotification(null, '200'), false);
  });

  it('validates comment, DM, and announcement Joi schemas and registers catalog entries', () => {
    assert.equal(createCommentSchema.validate({ content: '写得非常清晰！' }).error, undefined);
    assert.ok(createCommentSchema.validate({ content: '   ' }).error);
    assert.equal(pinCommentSchema.validate({ isTop: true }).error, undefined);
    assert.equal(
      sendMessageSchema.validate({ content: '你好，请问文章里的配置怎么用？' }).error,
      undefined
    );

    const okAnn = createAnnouncementSchema.validate({
      title: '系统升级通知',
      content: '今晚 23:00 进行例行维护',
      level: 'important',
      displayMode: 'both',
      status: 1
    });
    assert.equal(okAnn.error, undefined);

    assert.ok(apiCatalog.some((e) => e.id === 'comment-article-list'));
    assert.ok(apiCatalog.some((e) => e.id === 'notification-unread-summary'));
    assert.ok(apiCatalog.some((e) => e.id === 'dm-message-send'));
    assert.ok(apiCatalog.some((e) => e.id === 'announcement-active'));
  });

  it('loads the entire router index without middleware export errors', () => {
    const rootRouter = require('../src/router/index');
    assert.ok(rootRouter && typeof rootRouter.routes === 'function');
    const paths = rootRouter.stack.map((layer) => layer.path);
    assert.ok(paths.includes('/api/v1/articles/:articleId/comments'));
    assert.ok(paths.includes('/api/v1/notifications/unread-summary'));
    assert.ok(paths.includes('/api/v1/dm/conversations'));
    assert.ok(paths.includes('/api/v1/announcements/active'));
  });
});
