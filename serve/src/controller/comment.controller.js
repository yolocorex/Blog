/*
 * @Description: 文章评论与后台评论管理控制器
 */
const fs = require('fs');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');
const { clearCacheFiles } = require('../utils/index');
const { uploadImageToGitHub } = require('../infra/storage.service');
const commentService = require('../service/comment.service');

class CommentController {
  async listArticleComments(ctx) {
    const { articleId } = ctx.params;
    if (!isValidEntityId(articleId)) throw AppError.badRequest('文章 ID 格式不合法');
    const res = await commentService.listArticleComments(
      articleId,
      ctx.query,
      ctx.state.user?.userId || null
    );
    ctx.ok(res, '获取文章评论成功');
  }

  async listReplies(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const res = await commentService.listCommentReplies(
      id,
      ctx.query,
      ctx.state.user?.userId || null
    );
    ctx.ok(res, '获取子评论列表成功');
  }

  async create(ctx) {
    const { articleId } = ctx.params;
    if (!isValidEntityId(articleId)) throw AppError.badRequest('文章 ID 格式不合法');
    const res = await commentService.createComment(
      { articleId, ...ctx.request.body },
      ctx.state.user
    );
    ctx.ok(res, '评论发表成功');
  }

  async like(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const res = await commentService.toggleLike(id, ctx.state.user, 'like');
    ctx.ok(res, '点赞成功');
  }

  async unlike(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const res = await commentService.toggleLike(id, ctx.state.user, 'unlike');
    ctx.ok(res, '已取消点赞');
  }

  async pin(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const { isTop } = ctx.request.body;
    const res = await commentService.pinComment(id, isTop, ctx.state.user);
    ctx.ok(res, isTop ? '评论已置顶' : '已取消置顶');
  }

  async remove(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const res = await commentService.deleteComment(id, ctx.state.user);
    ctx.ok(res, '评论已删除');
  }

  async adminList(ctx) {
    const res = await commentService.listAdminComments(ctx.query);
    ctx.ok(res, '获取评论管理列表成功');
  }

  async adminUpdateStatus(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('评论 ID 格式不合法');
    const res = await commentService.updateCommentStatus(id, ctx.request.body.status);
    ctx.ok(res, Number(ctx.request.body.status) === 1 ? '评论已恢复显示' : '评论已隐藏');
  }

  /**
   * 登录用户上传评论图片（单张 <= 3MB，支持 png/jpg/jpeg/webp/gif）
   */
  async uploadCommentImage(ctx) {
    const { image } = ctx.request.files || {};
    const targetFile = Array.isArray(image) ? image[0] : image;
    if (!targetFile) {
      throw AppError.badRequest('请选择要上传的评论图片');
    }

    try {
      const buffer = await fs.promises.readFile(targetFile.filepath);
      const { cdnUrl } = await uploadImageToGitHub(buffer, targetFile.mimetype, 'comment');
      if (!cdnUrl) {
        throw new Error('Empty cdnUrl');
      }
      ctx.ok({ url: cdnUrl }, '评论图片上传成功');
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ err: err?.message }, 'upload_comment_image_failed');
      throw AppError.upstream('评论图片上传服务暂不可用，请稍后重试');
    } finally {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 5000);
    }
  }
}

module.exports = new CommentController();
