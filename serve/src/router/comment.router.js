/*
 * @Description: 文章评论与后台评论管理 RESTful 路由（/api/v1）
 */
const Router = require('koa-router');
const { auth, optionalAuth, requirePermission } = require('../middleware/auth.middleware');
const { uploadMiddleware } = require('../middleware/upload.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { createRateLimiter } = require('../middleware/rateLimit.middleware');
const { auditLog } = require('../middleware/operationLog.middleware');
const {
  listArticleCommentsQuerySchema,
  listRepliesQuerySchema,
  createCommentSchema,
  pinCommentSchema,
  adminListCommentsQuerySchema,
  adminCommentStatusSchema
} = require('../validators/comment.validator');
const commentController = require('../controller/comment.controller');

const router = new Router({ prefix: '/api/v1' });

const commentPostLimiter = createRateLimiter({
  prefix: 'rl:comment:post',
  windowSeconds: 60,
  max: 15
});

const commentImageUploadLimiter = createRateLimiter({
  prefix: 'rl:comment:image_upload',
  windowSeconds: 60,
  max: 20
});

// 评论附图上传（登录态 + 频控 + 单张 <= 3MB）
router.post(
  '/uploads/comment-images',
  auth,
  commentImageUploadLimiter,
  uploadMiddleware(
    {
      image: {
        type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'],
        require: true,
        multiple: false
      }
    },
    3
  ),
  commentController.uploadCommentImage
);

// 前台评论查询（支持游客与登录态）
router.get(
  '/articles/:articleId/comments',
  optionalAuth,
  joiValidate(listArticleCommentsQuerySchema),
  commentController.listArticleComments
);
router.get(
  '/comments/:id/replies',
  optionalAuth,
  joiValidate(listRepliesQuerySchema),
  commentController.listReplies
);

// 登录用户发表评论、点赞、置顶、删除
router.post(
  '/articles/:articleId/comments',
  auth,
  commentPostLimiter,
  joiValidate(createCommentSchema),
  commentController.create
);
router.post('/comments/:id/like', auth, commentController.like);
router.delete('/comments/:id/like', auth, commentController.unlike);
router.patch(
  '/comments/:id/pin',
  auth,
  joiValidate(pinCommentSchema),
  auditLog({
    module: 'comment',
    action: 'pin',
    targetType: 'comment',
    description: '置顶/取消置顶评论'
  }),
  commentController.pin
);
router.delete(
  '/comments/:id',
  auth,
  auditLog({ module: 'comment', action: 'delete', targetType: 'comment', description: '删除评论' }),
  commentController.remove
);

// 后台评论审核管理
router.get(
  '/admin/comments',
  auth,
  requirePermission('admin:comments'),
  joiValidate(adminListCommentsQuerySchema),
  commentController.adminList
);
router.patch(
  '/admin/comments/:id/status',
  auth,
  requirePermission('admin:comments'),
  joiValidate(adminCommentStatusSchema),
  auditLog({
    module: 'comment',
    action: 'toggle_status',
    targetType: 'comment',
    description: '隐藏/恢复评论'
  }),
  commentController.adminUpdateStatus
);

module.exports = router;
