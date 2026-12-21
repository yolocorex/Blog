/*
 * @Description: 企业级文章评论领域服务（一级分页、二级展开收起与独立分页、互斥置顶、幂等点赞、级联删除与后台管理）
 */
const { Op, literal, QueryTypes } = require('sequelize');
const {
  comment: Comment,
  commentLike: CommentLike,
  article: Article,
  user: User,
  sequelize
} = require('../model/index');
const { withTransaction } = require('../common/transaction');
const { parsePagination } = require('../common/pagination');
const { AppError } = require('../common/AppError');
const notificationService = require('./notification.service');
const userService = require('./user.service');

const SUB_COMMENT_PREVIEW_LIMIT = 2;

/**
 * 纯函数判断操作者是否有权置顶/取消置顶该评论（文章作者或管理员/超管）
 */
function canPinComment(operator, articleAuthorId) {
  if (!operator?.userId) return false;
  const isAdmin =
    operator.roleCode === 'super_admin' ||
    operator.roleCode === 'admin' ||
    Number(operator.role) === 1 ||
    Number(operator.role) === 2;
  if (isAdmin) return true;
  return Boolean(articleAuthorId && String(operator.userId) === String(articleAuthorId));
}

/**
 * 纯函数判断操作者是否有权删除该评论（评论作者、文章作者或管理员/超管）
 */
function canDeleteComment(operator, commentAuthorId, articleAuthorId) {
  if (!operator?.userId) return false;
  if (canPinComment(operator, articleAuthorId)) return true;
  return Boolean(commentAuthorId && String(operator.userId) === String(commentAuthorId));
}

function normalizeCommentImages(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\/.+/i.test(u))
    .slice(0, 3);
}

/**
 * 提取评论正文中通过 @用户名 提及的去重用户名列表（单条最多触发 5 位）
 */
function extractMentionUsernames(content = '') {
  if (!content || typeof content !== 'string') return [];
  const matches = content.matchAll(/@([\u4e00-\u9fa5a-zA-Z0-9_-]{2,20})/g);
  const seen = new Set();
  for (const match of matches) {
    const name = match[1];
    if (name && !seen.has(name)) {
      seen.add(name);
      if (seen.size >= 5) break;
    }
  }
  return Array.from(seen);
}

function serializeComment(row, likedSet, articleAuthorId) {
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
  const id = String(plain.id);
  const authorId = plain.userId ? String(plain.userId) : null;
  return {
    id,
    articleId: String(plain.articleId),
    userId: authorId,
    level: plain.level,
    rootCommentId: plain.rootCommentId ? String(plain.rootCommentId) : null,
    parentId: plain.parentId ? String(plain.parentId) : null,
    replyToUserId: plain.replyToUserId ? String(plain.replyToUserId) : null,
    content: plain.content,
    images: normalizeCommentImages(plain.images),
    isTop: Boolean(plain.isTop),
    likeCount: Number(plain.likeCount || 0),
    replyCount: Number(plain.replyCount || 0),
    status: Number(plain.status ?? 1),
    likedByMe: likedSet.has(id),
    isArticleAuthor: Boolean(articleAuthorId && authorId && String(articleAuthorId) === authorId),
    createdAt: plain.createdAt,
    user: plain.user
      ? {
          id: String(plain.user.id),
          username: plain.user.username,
          avatar: plain.user.avatar || ''
        }
      : null,
    replyToUser: plain.replyToUser
      ? {
          id: String(plain.replyToUser.id),
          username: plain.replyToUser.username,
          avatar: plain.replyToUser.avatar || ''
        }
      : null
  };
}

class CommentService {
  /**
   * 批量查询当前用户对一组评论的点赞集合
   */
  async _getLikedCommentIdSet(commentIds, currentUserId) {
    if (!currentUserId || !commentIds.length) return new Set();
    const likes = await CommentLike.findAll({
      attributes: ['commentId'],
      where: {
        userId: String(currentUserId),
        commentId: { [Op.in]: commentIds.map(String) }
      }
    });
    return new Set(likes.map((item) => String(item.commentId)));
  }

  /**
   * 分页查询文章的一级评论（置顶优先，支持最热/最新排序，并附带每条前 2 条子评论预览）
   */
  async listArticleComments(
    articleId,
    { pageNum = 1, pageSize = 10, sort = 'hot' } = {},
    currentUserId = null
  ) {
    const article = await Article.findByPk(String(articleId), {
      attributes: ['id', 'userId', 'commentCount']
    });
    if (!article) {
      throw AppError.notFound('文章不存在');
    }

    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 10, maxSize: 50 });

    const order =
      sort === 'latest'
        ? [
            ['isTop', 'DESC'],
            ['createdAt', 'DESC'],
            ['id', 'DESC']
          ]
        : [
            ['isTop', 'DESC'],
            ['likeCount', 'DESC'],
            ['replyCount', 'DESC'],
            ['createdAt', 'DESC']
          ];

    const { count, rows } = await Comment.findAndCountAll({
      where: {
        articleId: String(articleId),
        level: 1,
        status: 1
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'avatar'],
          required: false
        }
      ],
      order,
      offset,
      limit
    });

    const rootIds = rows.map((r) => String(r.id));
    // 使用 MySQL 8 窗口函数仅提取每条一级评论前 N 条子回复 ID，避免热评万级子回复全表拉进内存
    const previewRepliesByRoot = new Map();
    const allSubIds = [];
    if (rootIds.length > 0) {
      const topSubIdRows = await sequelize.query(
        `SELECT id FROM (
          SELECT id, root_comment_id,
            ROW_NUMBER() OVER (PARTITION BY root_comment_id ORDER BY created_at ASC, id ASC) AS rn
          FROM comments
          WHERE root_comment_id IN (:rootIds) AND level = 2 AND status = 1 AND deleted_at IS NULL
        ) ranked
        WHERE rn <= :previewLimit`,
        {
          replacements: { rootIds, previewLimit: SUB_COMMENT_PREVIEW_LIMIT },
          type: QueryTypes.SELECT
        }
      );

      const previewIds = topSubIdRows.map((r) => String(r.id));
      if (previewIds.length > 0) {
        const subRows = await Comment.findAll({
          where: { id: { [Op.in]: previewIds } },
          include: [
            {
              model: User,
              as: 'user',
              attributes: ['id', 'username', 'avatar'],
              required: false
            },
            {
              model: User,
              as: 'replyToUser',
              attributes: ['id', 'username', 'avatar'],
              required: false
            }
          ],
          order: [
            ['createdAt', 'ASC'],
            ['id', 'ASC']
          ]
        });

        for (const sub of subRows) {
          const rid = String(sub.rootCommentId);
          if (!previewRepliesByRoot.has(rid)) previewRepliesByRoot.set(rid, []);
          previewRepliesByRoot.get(rid).push(sub);
          allSubIds.push(String(sub.id));
        }
      }
    }

    const likedSet = await this._getLikedCommentIdSet([...rootIds, ...allSubIds], currentUserId);
    const articleAuthorId = article.userId ? String(article.userId) : null;

    const list = rows.map((rootRow) => {
      const serialized = serializeComment(rootRow, likedSet, articleAuthorId);
      const previewRows = previewRepliesByRoot.get(serialized.id) || [];
      return {
        ...serialized,
        repliesPreview: previewRows.map((sub) => serializeComment(sub, likedSet, articleAuthorId))
      };
    });

    return {
      list,
      total: count,
      articleCommentCount: Number(article.commentCount || 0),
      articleAuthorId,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 独立分页查询某条一级评论下的二级子评论（支持展开/收起与过多分页查看）
   */
  async listCommentReplies(
    rootCommentId,
    { pageNum = 1, pageSize = 10 } = {},
    currentUserId = null
  ) {
    const rootComment = await Comment.findByPk(String(rootCommentId), {
      attributes: ['id', 'articleId', 'level', 'status']
    });
    if (!rootComment || rootComment.level !== 1 || rootComment.status !== 1) {
      throw AppError.notFound('目标评论不存在');
    }

    const article = await Article.findByPk(String(rootComment.articleId), {
      attributes: ['id', 'userId']
    });
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 10, maxSize: 50 });

    const { count, rows } = await Comment.findAndCountAll({
      where: {
        rootCommentId: String(rootCommentId),
        level: 2,
        status: 1
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'avatar'],
          required: false
        },
        {
          model: User,
          as: 'replyToUser',
          attributes: ['id', 'username', 'avatar'],
          required: false
        }
      ],
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC']
      ],
      offset,
      limit
    });

    const likedSet = await this._getLikedCommentIdSet(
      rows.map((r) => String(r.id)),
      currentUserId
    );
    const articleAuthorId = article?.userId ? String(article.userId) : null;

    return {
      list: rows.map((row) => serializeComment(row, likedSet, articleAuthorId)),
      total: count,
      hasMore: offset + rows.length < count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 发表一级评论或二级回复（事务内同步评论计数，事务后触发站内通知与文章频道 WS 推送）
   */
  async createComment(
    {
      articleId,
      content = '',
      images = [],
      rootCommentId = null,
      parentId = null,
      replyToUserId = null
    },
    operator
  ) {
    await userService.assertUserNotBanned(operator.userId, '发表评论');

    const article = await Article.findByPk(String(articleId), {
      attributes: ['id', 'title', 'userId', 'status']
    });
    if (!article || article.status !== 1) {
      throw AppError.notFound('文章不存在或未发布');
    }

    let level = 1;
    let resolvedRootId = null;
    let resolvedParentId = null;
    let resolvedReplyToUserId = null;

    if (rootCommentId || parentId) {
      const lookupId = String(rootCommentId || parentId);
      const targetParent = await Comment.findByPk(lookupId, {
        attributes: ['id', 'articleId', 'userId', 'level', 'rootCommentId', 'status']
      });
      if (
        !targetParent ||
        String(targetParent.articleId) !== String(articleId) ||
        targetParent.status !== 1
      ) {
        throw AppError.notFound('回复的目标评论不存在');
      }
      level = 2;
      resolvedRootId =
        targetParent.level === 1 ? String(targetParent.id) : String(targetParent.rootCommentId);
      resolvedParentId = String(parentId || targetParent.id);
      resolvedReplyToUserId = replyToUserId
        ? String(replyToUserId)
        : targetParent.userId
          ? String(targetParent.userId)
          : null;
    }

    const normalizedImages = normalizeCommentImages(images);
    const trimmedContent = String(content || '').trim();

    const createdId = await withTransaction(async (transaction) => {
      const created = await Comment.create(
        {
          articleId: String(articleId),
          userId: String(operator.userId),
          level,
          rootCommentId: resolvedRootId,
          parentId: resolvedParentId,
          replyToUserId: resolvedReplyToUserId,
          content: trimmedContent,
          images: normalizedImages.length > 0 ? normalizedImages : null,
          isTop: false,
          likeCount: 0,
          replyCount: 0,
          status: 1
        },
        { transaction }
      );

      await Article.increment('commentCount', {
        by: 1,
        where: { id: String(articleId) },
        transaction
      });

      if (level === 2 && resolvedRootId) {
        await Comment.increment('replyCount', {
          by: 1,
          where: { id: resolvedRootId },
          transaction
        });
      }

      return String(created.id);
    });

    const fullRow = await Comment.findByPk(createdId, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'username', 'avatar'], required: false },
        {
          model: User,
          as: 'replyToUser',
          attributes: ['id', 'username', 'avatar'],
          required: false
        }
      ]
    });

    const serialized = serializeComment(fullRow, new Set(), article.userId);

    // 事务外异步触发站内通知与实时推送（Fail-Open）
    const preview =
      trimmedContent.slice(0, 120) || (normalizedImages.length > 0 ? '[图片评论]' : '');
    const notifiedUserIds = new Set([String(operator.userId)]);
    if (level === 1 && article.userId) {
      notifiedUserIds.add(String(article.userId));
      void notificationService.createNotification({
        fromUserId: operator.userId,
        toUserId: article.userId,
        articleId: article.id,
        commentId: createdId,
        type: notificationService.NOTIFICATION_TYPE.COMMENT_ARTICLE,
        title: `${operator.username} 评论了你的文章`,
        content: preview,
        targetType: notificationService.TARGET_TYPE.ARTICLE,
        targetId: article.id,
        extra: { articleTitle: article.title }
      });
    } else if (level === 2) {
      // 通知被回复人
      if (resolvedReplyToUserId) {
        notifiedUserIds.add(String(resolvedReplyToUserId));
        void notificationService.createNotification({
          fromUserId: operator.userId,
          toUserId: resolvedReplyToUserId,
          articleId: article.id,
          commentId: createdId,
          type: notificationService.NOTIFICATION_TYPE.REPLY_COMMENT,
          title: `${operator.username} 回复了你的评论`,
          content: preview,
          targetType: notificationService.TARGET_TYPE.COMMENT,
          targetId: createdId,
          extra: { articleTitle: article.title, rootCommentId: resolvedRootId }
        });
      }
      // 若文章作者不是被回复人且不是评论本人，也通知文章作者
      if (
        article.userId &&
        String(article.userId) !== String(resolvedReplyToUserId || '') &&
        String(article.userId) !== String(operator.userId)
      ) {
        notifiedUserIds.add(String(article.userId));
        void notificationService.createNotification({
          fromUserId: operator.userId,
          toUserId: article.userId,
          articleId: article.id,
          commentId: createdId,
          type: notificationService.NOTIFICATION_TYPE.COMMENT_ARTICLE,
          title: `${operator.username} 在你的文章下发表了回复`,
          content: preview,
          targetType: notificationService.TARGET_TYPE.ARTICLE,
          targetId: article.id,
          extra: { articleTitle: article.title }
        });
      }
    }

    // 解析正文中的 @用户名 提及，向未被通知过的匹配用户发送实时站内提醒
    const mentionNames = extractMentionUsernames(trimmedContent);
    if (mentionNames.length > 0) {
      void User.findAll({
        where: { username: { [Op.in]: mentionNames } },
        attributes: ['id', 'username'],
        raw: true
      })
        .then((mentionedUsers) => {
          for (const targetUser of mentionedUsers) {
            const targetUid = String(targetUser.id);
            if (notifiedUserIds.has(targetUid)) continue;
            notifiedUserIds.add(targetUid);
            void notificationService.createNotification({
              fromUserId: operator.userId,
              toUserId: targetUid,
              articleId: article.id,
              commentId: createdId,
              type: notificationService.NOTIFICATION_TYPE.REPLY_COMMENT,
              title: `${operator.username} 在评论中 @ 了你`,
              content: preview,
              targetType: notificationService.TARGET_TYPE.COMMENT,
              targetId: createdId,
              extra: { articleTitle: article.title, mention: true }
            });
          }
        })
        .catch(() => {});
    }

    void notificationService.publishRealtimeEvent(`comment:${String(articleId)}`, {
      type: 'COMMENT_CREATED',
      articleId: String(articleId),
      comment: serialized
    });

    return serialized;
  }

  /**
   * 幂等点赞 / 取消点赞评论（事务原子维护 likeCount 并触发点赞通知）
   */
  async toggleLike(commentId, operator, likeAction) {
    const comment = await Comment.findByPk(String(commentId), {
      attributes: ['id', 'articleId', 'userId', 'content', 'likeCount', 'status']
    });
    if (!comment || comment.status !== 1) {
      throw AppError.notFound('评论不存在');
    }

    let changed = false;
    await withTransaction(async (transaction) => {
      const existing = await CommentLike.findOne({
        where: { commentId: String(commentId), userId: String(operator.userId) },
        transaction
      });

      if (likeAction === 'like' && !existing) {
        await CommentLike.create(
          { commentId: String(commentId), userId: String(operator.userId) },
          { transaction }
        );
        await Comment.increment('likeCount', {
          by: 1,
          where: { id: String(commentId) },
          transaction
        });
        changed = true;
      } else if (likeAction === 'unlike' && existing) {
        await CommentLike.destroy({
          where: { id: existing.id },
          transaction
        });
        await Comment.update(
          { likeCount: literal('GREATEST(like_count - 1, 0)') },
          { where: { id: String(commentId) }, transaction }
        );
        changed = true;
      }
    });

    const refreshed = await Comment.findByPk(String(commentId), { attributes: ['likeCount'] });

    if (changed && likeAction === 'like' && comment.userId) {
      const article = await Article.findByPk(String(comment.articleId), { attributes: ['title'] });
      void notificationService.createNotification({
        fromUserId: operator.userId,
        toUserId: comment.userId,
        articleId: comment.articleId,
        commentId: comment.id,
        type: notificationService.NOTIFICATION_TYPE.LIKE_COMMENT,
        title: `${operator.username} 赞了你的评论`,
        content: String(comment.content || '').slice(0, 120),
        targetType: notificationService.TARGET_TYPE.COMMENT,
        targetId: comment.id,
        extra: { articleTitle: article?.title || '' }
      });
    }

    return {
      commentId: String(commentId),
      likedByMe: likeAction === 'like',
      likeCount: Number(refreshed?.likeCount || 0)
    };
  }

  /**
   * 置顶 / 取消置顶一级评论（仅文章作者或管理员/超管；单篇文章仅保留 1 条置顶，新置顶自动替换旧置顶）
   */
  async pinComment(commentId, isTop, operator) {
    const comment = await Comment.findByPk(String(commentId), {
      attributes: ['id', 'articleId', 'level', 'status', 'isTop']
    });
    if (!comment) {
      throw AppError.notFound('评论不存在');
    }
    if (comment.level !== 1) {
      throw AppError.business('仅支持置顶一级主评论');
    }

    const article = await Article.findByPk(String(comment.articleId), {
      attributes: ['id', 'userId']
    });
    if (!canPinComment(operator, article?.userId)) {
      throw AppError.forbidden('仅文章作者或管理员可以置顶评论');
    }

    await withTransaction(async (transaction) => {
      if (isTop) {
        // 互斥置顶：先取消该文章下原有置顶评论
        await Comment.update(
          { isTop: false },
          { where: { articleId: String(comment.articleId), isTop: true }, transaction }
        );
      }
      await Comment.update(
        { isTop: Boolean(isTop) },
        { where: { id: String(commentId) }, transaction }
      );
    });

    return { commentId: String(commentId), isTop: Boolean(isTop) };
  }

  /**
   * 删除评论（作者/文章作者/管理员可删；一级评论级联清理二级子评论与点赞并准确回扣计数）
   */
  async deleteComment(commentId, operator) {
    const comment = await Comment.findByPk(String(commentId), {
      attributes: ['id', 'articleId', 'userId', 'level', 'rootCommentId']
    });
    if (!comment) {
      throw AppError.notFound('评论不存在');
    }

    const article = await Article.findByPk(String(comment.articleId), {
      attributes: ['id', 'userId']
    });
    if (!canDeleteComment(operator, comment.userId, article?.userId)) {
      throw AppError.forbidden('您无权删除该评论');
    }

    const removedTotal = await withTransaction(async (transaction) => {
      let targetIds = [String(comment.id)];
      if (comment.level === 1) {
        const children = await Comment.findAll({
          attributes: ['id'],
          where: { rootCommentId: String(comment.id) },
          transaction
        });
        targetIds = [String(comment.id), ...children.map((c) => String(c.id))];
      }

      await CommentLike.destroy({
        where: { commentId: { [Op.in]: targetIds } },
        transaction
      });

      const deletedCount = await Comment.destroy({
        where: { id: { [Op.in]: targetIds } },
        transaction
      });

      if (deletedCount > 0) {
        await Article.update(
          { commentCount: literal(`GREATEST(comment_count - ${deletedCount}, 0)`) },
          { where: { id: String(comment.articleId) }, transaction }
        );
      }

      if (comment.level === 2 && comment.rootCommentId) {
        await Comment.update(
          { replyCount: literal('GREATEST(reply_count - 1, 0)') },
          { where: { id: String(comment.rootCommentId) }, transaction }
        );
      }

      return deletedCount;
    });

    return { commentId: String(commentId), removedCount: removedTotal };
  }

  /**
   * 后台分页查询全部评论（支持关键词、文章、审核状态、置顶筛选）
   */
  async listAdminComments({ pageNum = 1, pageSize = 15, keyword, articleId, status, isTop } = {}) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 15, maxSize: 100 });

    const where = {};
    if (keyword) {
      where.content = { [Op.like]: `%${String(keyword).trim()}%` };
    }
    if (articleId) {
      where.articleId = String(articleId);
    }
    if (status !== undefined && status !== '') {
      where.status = Number(status);
    }
    if (isTop !== undefined && isTop !== '') {
      where.isTop = isTop === true || isTop === 'true';
    }

    const { count, rows } = await Comment.findAndCountAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'username', 'avatar'], required: false },
        { model: Article, as: 'article', attributes: ['id', 'title', 'userId'], required: false }
      ],
      order: [
        ['isTop', 'DESC'],
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ],
      offset,
      limit
    });

    const list = rows.map((row) => {
      const plain = row.get({ plain: true });
      return {
        id: String(plain.id),
        articleId: String(plain.articleId),
        articleTitle: plain.article?.title || '-',
        userId: plain.userId ? String(plain.userId) : null,
        username: plain.user?.username || '匿名用户',
        avatar: plain.user?.avatar || '',
        level: plain.level,
        rootCommentId: plain.rootCommentId ? String(plain.rootCommentId) : null,
        content: plain.content,
        isTop: Boolean(plain.isTop),
        likeCount: Number(plain.likeCount || 0),
        replyCount: Number(plain.replyCount || 0),
        status: Number(plain.status ?? 1),
        createdAt: plain.createdAt
      };
    });

    return { list, total: count, pageNum: safePage, pageSize: safeSize };
  }

  /**
   * 后台切换评论显示/隐藏状态
   */
  async updateCommentStatus(commentId, status) {
    const [updated] = await Comment.update(
      { status: Number(status) },
      { where: { id: String(commentId) } }
    );
    if (!updated) throw AppError.notFound('评论不存在');
    return { commentId: String(commentId), status: Number(status) };
  }
}

const service = new CommentService();
service.canPinComment = canPinComment;
service.canDeleteComment = canDeleteComment;

module.exports = service;
