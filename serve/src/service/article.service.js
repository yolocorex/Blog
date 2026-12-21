/*
 * @Description: 文章领域服务（64-bit 雪花 ID、列表禁查 MEDIUMTEXT、作者/标签下推分页、limit+1 游标与字数统计）
 */
const { Sequelize, Op } = require('sequelize');

const {
  article: Article,
  tag: Tag,
  category: Category,
  user: User,
  favorite: Favorite,
  articleTag: ArticleTag,
  comment: Comment,
  notification: Notification
} = require('../model/index');
const { yyyymmddToDateTime } = require('../utils/index');
const { isValidEntityId } = require('../common/idGenerator');
const { parsePagination, parseCursorLimit, buildCursorResult } = require('../common/pagination');
const notificationService = require('./notification.service');

/**
 * 统计 Markdown 正文有效字数（剔除空白字符，供阅读时长估算）
 *
 * @param {string} [content=''] Markdown 原文
 * @returns {number} 有效字数
 */
function countMarkdownWords(content = '') {
  if (typeof content !== 'string') return 0;
  return content.replace(/\s+/g, '').length;
}

class ArticleService {
  /**
   * 根据文章 ID 查询基础归属信息（用于权限校验与更新前查旧封面）
   *
   * @param {string} id 文章雪花 ID
   * @param {import('sequelize').Transaction} [transaction] 可选事务对象
   * @returns {Promise<{ id: string, userId: string, coverImage: string, status: number, publishedAt: string|null } | null>}
   */
  async getArticleOwnerById(id, transaction) {
    const res = await Article.findByPk(id, {
      attributes: ['id', 'userId', 'coverImage', 'status', 'publishedAt'],
      transaction
    });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 批量查询文章归属信息（用于删除前校验普通管理员归属权）
   *
   * @param {string[]} ids 文章雪花 ID 数组
   * @param {import('sequelize').Transaction} [transaction] 可选事务对象
   * @returns {Promise<Array<{ id: string, userId: string }>>}
   */
  async findArticlesOwners(ids, transaction) {
    const rows = await Article.findAll({
      where: { id: ids },
      attributes: ['id', 'userId'],
      transaction
    });
    return rows.map((row) => row.get({ plain: true }));
  }

  /**
   * 查询指定作者名下是否存在除当前文章外的同名文章
   *
   * @param {object} params 查询条件
   * @param {string} [params.id] 需排除的文章 ID
   * @param {string} params.userId 作者 ID
   * @param {string} params.title 文章标题
   * @returns {Promise<{ id: string, title: string } | null>}
   */
  async getArticleInfo({ id, userId, title }) {
    const whereOpt = { title, userId };
    if (id) whereOpt.id = { [Op.ne]: id };

    const res = await Article.findOne({
      attributes: ['id', 'title'],
      where: whereOpt
    });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 高性能分页查询文章列表（作者条件下推第 1 步分页、EXISTS 过滤标签、空 ID 短路、列表禁查 content、并行 COUNT）
   *
   * @param {object} params 查询参数
   * @param {string} [params.categoryId] 分类雪花 ID（'0' 表示未分类）
   * @param {string} [params.keyword] 标题/摘要搜索关键词
   * @param {string} [params.tagId] 标签雪花 ID
   * @param {string} [params.publishTimeRange] 发布起止日期 YYYYMMDD,YYYYMMDD
   * @param {string} [params.userId] 强制过滤的作者雪花 ID
   * @param {string} [params.username] 作者名模糊筛选（仅超管）
   * @param {number} [params.status] 文章状态（0 草稿 / 1 已发布 / 2 归档）
   * @param {boolean} [params.isTop] 是否置顶
   * @param {'new'|'hot'} [params.sort='new'] 排序方式
   * @param {number|string} [params.pageNum=1] 页码
   * @param {number|string} [params.pageSize=10] 每页条数（上限 100）
   * @returns {Promise<{ list: object[], total: number, pageNum: number, pageSize: number }>}
   */
  async findArticle({
    categoryId,
    keyword,
    tagId,
    publishTimeRange,
    userId,
    username,
    status,
    isTop,
    sort = 'new',
    pageNum,
    pageSize
  }) {
    const pagination = parsePagination({ pageNum, pageSize });
    const articleOrder =
      sort === 'hot'
        ? [
            ['viewCount', 'DESC'],
            ['id', 'DESC']
          ]
        : [
            ['isTop', 'DESC'],
            ['createdAt', 'DESC'],
            ['id', 'DESC']
          ];

    const andConditions = [];
    const replacements = {};

    // 下推作者过滤到第 1 步，根治旧版分页条数不足与总数不匹配问题
    if (userId) {
      andConditions.push({ userId });
    }
    if (status !== undefined && status !== '') {
      andConditions.push({ status: Number(status) });
    }
    if (isTop !== undefined && isTop !== '') {
      andConditions.push({ isTop: Boolean(Number(isTop) || isTop === true || isTop === 'true') });
    }

    if (keyword) {
      // 列表搜索优先命中 title 与 summary，避免全表扫描 MEDIUMTEXT 正文
      andConditions.push({
        [Op.or]: {
          title: { [Op.like]: `%${keyword}%` },
          summary: { [Op.like]: `%${keyword}%` }
        }
      });
    }

    if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
      if (String(categoryId) === '0') {
        andConditions.push({ categoryId: { [Op.is]: null } });
      } else {
        andConditions.push({ categoryId: String(categoryId) });
      }
    }

    if (publishTimeRange) {
      const [start, end] = String(publishTimeRange).split(',');
      if (start && end) {
        andConditions.push({
          createdAt: {
            [Op.between]: [yyyymmddToDateTime(start.trim()), yyyymmddToDateTime(end.trim(), true)]
          }
        });
      } else if (start) {
        andConditions.push({ createdAt: { [Op.gte]: yyyymmddToDateTime(start.trim()) } });
      } else if (end) {
        andConditions.push({ createdAt: { [Op.lte]: yyyymmddToDateTime(end.trim(), true) } });
      }
    }

    // 使用参数化 EXISTS 过滤标签，避免多对多 JOIN 引起分页行膨胀
    if (tagId && isValidEntityId(tagId)) {
      replacements.filterTagId = String(tagId);
      andConditions.push(
        Sequelize.literal(
          'EXISTS (SELECT 1 FROM article_tags at WHERE at.article_id = article.id AND at.tag_id = :filterTagId)'
        )
      );
    }

    const userFilterInclude = username
      ? [
          {
            model: User,
            as: 'user',
            attributes: [],
            where: { username: { [Op.like]: `%${username}%` } },
            required: true,
            paranoid: false
          }
        ]
      : [];

    const whereClause = andConditions.length ? { [Op.and]: andConditions } : {};

    // 并行执行第 1 步 ID 分页与总条数统计
    const [articleIdRows, total] = await Promise.all([
      Article.findAll({
        attributes: ['id'],
        where: whereClause,
        replacements,
        include: userFilterInclude,
        limit: pagination.limit,
        offset: pagination.offset,
        order: articleOrder,
        subQuery: false
      }),
      Article.count({
        where: whereClause,
        replacements,
        include: userFilterInclude,
        distinct: true
      })
    ]);

    const articleIds = articleIdRows.map((a) => a.id);
    // 空页短路：避免发起无意义的 IN () 查询
    if (articleIds.length === 0) {
      return {
        list: [],
        total,
        pageNum: pagination.pageNum,
        pageSize: pagination.pageSize
      };
    }

    // 第 2 步按精准 ID 集合加载元数据（严禁加载 MEDIUMTEXT content 正文）
    const rows = await Article.findAll({
      where: { id: articleIds },
      attributes: { exclude: ['content'] },
      include: [
        {
          model: Tag,
          as: 'tags',
          attributes: ['id', 'name'],
          through: { attributes: [] },
          required: false
        },
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'deletedAt'],
          paranoid: false,
          required: false
        }
      ],
      order: articleOrder
    });

    return {
      list: rows.map((row) => row.get({ plain: true })),
      total,
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 前台公开文章游标滚动查询（仅查已发布 status=1、limit+1 精准判定 hasMore、参数化标签过滤）
   *
   * @param {object} params 游标查询参数
   * @returns {Promise<{ list: object[], nextCursor: { lastId: string, lastSortValue: unknown } | null, hasMore: boolean }>}
   */
  async loadMoreArticle({
    keyword,
    tagId,
    categoryId,
    lastId,
    lastSortValue,
    limit,
    sort = 'new'
  }) {
    const safeLimit = parseCursorLimit(limit, 20);
    const order =
      sort === 'hot'
        ? [
            ['viewCount', 'DESC'],
            ['id', 'DESC']
          ]
        : [
            ['createdAt', 'DESC'],
            ['id', 'DESC']
          ];

    const andConditions = [{ status: 1 }];
    const replacements = {};

    if (keyword) {
      andConditions.push({
        [Op.or]: {
          title: { [Op.like]: `%${keyword}%` },
          summary: { [Op.like]: `%${keyword}%` }
        }
      });
    }

    if (categoryId && isValidEntityId(categoryId)) {
      andConditions.push({ categoryId: String(categoryId) });
    }

    if (lastId && lastSortValue !== undefined && lastSortValue !== '') {
      const sortField = sort === 'new' ? 'createdAt' : 'viewCount';
      const sortValue = sort === 'new' ? lastSortValue : Number.parseInt(lastSortValue, 10);

      andConditions.push({
        [Op.or]: [
          { [sortField]: { [Op.lt]: sortValue } },
          {
            [Op.and]: [{ [sortField]: sortValue }, { id: { [Op.lt]: String(lastId) } }]
          }
        ]
      });
    }

    if (tagId) {
      const parsedTagIds = String(tagId)
        .split(',')
        .map((v) => v.trim())
        .filter(isValidEntityId);

      if (parsedTagIds.length > 0) {
        replacements.tagIds = parsedTagIds;
        andConditions.push(
          Sequelize.literal(
            'EXISTS (SELECT 1 FROM article_tags at WHERE at.article_id = article.id AND at.tag_id IN (:tagIds))'
          )
        );
      }
    }

    // 查 safeLimit + 1 条以精准计算 hasMore
    const rows = await Article.findAll({
      where: { [Op.and]: andConditions },
      replacements,
      limit: safeLimit + 1,
      attributes: { exclude: ['updatedAt', 'content'] },
      order,
      include: [
        {
          model: Tag,
          as: 'tags',
          attributes: ['id', 'name'],
          through: { attributes: [] }
        },
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name'],
          required: false
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username']
        }
      ]
    });

    const plainRows = rows.map((row) => row.get({ plain: true }));
    return buildCursorResult(plainRows, safeLimit, (lastRecord) => ({
      lastId: String(lastRecord.id),
      lastSortValue: sort === 'new' ? lastRecord.createdAt : lastRecord.viewCount
    }));
  }

  /**
   * 查询单篇文章详情（仅 status=1 对公众可见，草稿/归档仅作者本人或超管可预览）
   *
   * @param {string} id 文章雪花 ID
   * @param {string|null} [userId] 当前登录用户 ID（来自可选鉴权）
   * @param {number|null} [role] 当前登录用户角色
   * @returns {Promise<object|null>} 文章详情纯对象
   */
  async findOneArticle(id, userId = null, role = null) {
    const res = await Article.findOne({
      where: { id },
      attributes: { exclude: ['updatedAt'] },
      include: [
        {
          model: Tag,
          as: 'tags',
          attributes: ['id', 'name'],
          through: { attributes: [] }
        },
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'avatar']
        }
      ].concat(
        userId
          ? [
              {
                model: Favorite,
                as: 'favorites',
                where: { userId },
                required: false,
                attributes: ['id']
              }
            ]
          : []
      )
    });

    if (!res) return null;

    const plain = res.get({ plain: true });
    // 非发布态文章仅允许原作者或超级管理员查看
    if (plain.status !== 1 && role !== 1 && String(userId || '') !== String(plain.userId || '')) {
      return null;
    }

    return plain;
  }

  /**
   * SQL 层原子自增文章浏览量（避免并发读-改-写丢计数）
   *
   * @param {string} id 文章雪花 ID
   * @returns {Promise<boolean>} 文章存在且自增成功返回 true
   */
  async reportArticleView(id) {
    const res = await Article.update(
      { viewCount: Sequelize.literal('`view_count` + 1') },
      { where: { id, status: 1 } }
    );
    return res[0] > 0;
  }

  /**
   * 批量硬删除文章（逻辑外键策略：同一事务内显式清理标签关联、收藏、评论并置空通知引用）
   *
   * @param {string[]} ids 文章雪花 ID 数组
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<boolean>} 是否删除成功
   */
  async removeArticle(ids, transaction) {
    await ArticleTag.destroy({ where: { articleId: ids }, transaction });
    await Favorite.destroy({ where: { articleId: ids }, transaction });
    await Comment.destroy({ where: { articleId: ids }, force: true, transaction });
    await Notification.update(
      { articleId: null },
      { where: { articleId: ids }, paranoid: false, transaction }
    );

    const res = await Article.destroy({
      where: { id: ids },
      lock: true,
      transaction
    });
    return res > 0;
  }

  /**
   * 更新文章信息并返回旧封面地址（旧图清理交由调用方在事务提交后异步执行）
   *
   * @param {object} payload 更新字段
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<{ updated: boolean, oldCoverImage: string }>}
   */
  async updateArticle(
    {
      id,
      userId,
      categoryId,
      title,
      summary,
      content,
      tagIds,
      coverImage,
      status,
      isTop,
      clearReviewMeta = false
    },
    transaction
  ) {
    const article = await Article.findByPk(id, { transaction });
    if (!article) return { updated: false, oldCoverImage: '' };

    const oldData = article.get({ plain: true });
    const oldCoverImage = oldData.coverImage || '';

    const newArticle = {};
    if (userId) newArticle.userId = userId;
    if (categoryId) newArticle.categoryId = categoryId;
    if (title) newArticle.title = title;
    if (summary) newArticle.summary = summary;
    if (content !== undefined) {
      newArticle.content = content;
      newArticle.wordCount = countMarkdownWords(content);
    }
    if (coverImage) newArticle.coverImage = coverImage;
    if (status !== undefined) {
      newArticle.status = Number(status);
      if (Number(status) === 1 && !oldData.publishedAt) {
        newArticle.publishedAt = new Date();
      }
    }
    if (clearReviewMeta) {
      newArticle.reviewRemark = null;
      newArticle.reviewedBy = null;
      newArticle.reviewedAt = null;
    }
    if (isTop !== undefined) {
      newArticle.isTop = Boolean(isTop);
    }

    const res = await Article.update(newArticle, {
      where: { id },
      lock: true,
      transaction
    });

    if (res[0] > 0) {
      if (Array.isArray(tagIds)) {
        await article.setTags(tagIds, { lock: true, transaction });
      }
      return {
        updated: true,
        oldCoverImage: coverImage && oldCoverImage !== coverImage ? oldCoverImage : ''
      };
    }

    return { updated: false, oldCoverImage: '' };
  }

  /**
   * 批量原子更新文章收藏数（取消收藏用 GREATEST 防负值）
   *
   * @param {string[]} articleIds 文章雪花 ID 数组
   * @param {'add'|'remove'} action 操作类型
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<boolean>}
   */
  async updateArticleFavoriteCount(articleIds, action, transaction) {
    const res = await Article.update(
      {
        favoriteCount: Sequelize.literal(
          action === 'add' ? '`favorite_count` + 1' : 'GREATEST(`favorite_count` - 1, 0)'
        )
      },
      { where: { id: articleIds }, transaction }
    );

    return res[0] > 0;
  }

  /**
   * 查询待导出的文章列表（普管仅能导出本人文章；全量导出仅导出操作者本人文章）
   *
   * @param {string|undefined} ids 逗号分隔的文章雪花 ID 字符串
   * @param {string} userId 操作用户雪花 ID
   * @param {number} role 用户角色
   * @returns {Promise<object[]>}
   */
  async outputArticle(ids, userId, role) {
    if (ids) {
      const whereOpt = {};
      if (role !== 1) whereOpt.userId = userId;
      whereOpt.id = String(ids)
        .split(',')
        .map((v) => v.trim())
        .filter(isValidEntityId);

      if (whereOpt.id.length === 0) return [];

      const res = await Article.findAll({ where: whereOpt });
      return res.map((row) => row.get({ plain: true }));
    }

    const res = await Article.findAll({
      where: { userId },
      attributes: ['id', 'categoryId', 'title', 'summary', 'content'],
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        }
      ]
    });
    return res.map((row) => row.get({ plain: true }));
  }

  /**
   * 创建文章并绑定标签（自动生成雪花 ID、统计字数并设置发布时间）
   *
   * @param {object} payload 文章数据
   * @param {import('sequelize').Transaction} transaction Sequelize 事务对象
   * @returns {Promise<object|null>}
   */
  async createArticle(
    { userId, title, summary, categoryId, tagIds, content, coverImage, status = 1, isTop = false },
    transaction
  ) {
    const normalizedStatus = Number(status);
    const res = await Article.create(
      {
        userId,
        categoryId,
        title,
        summary,
        content,
        coverImage,
        status: normalizedStatus,
        isTop: Boolean(isTop),
        publishedAt: normalizedStatus === 1 ? new Date() : null,
        wordCount: countMarkdownWords(content)
      },
      { transaction }
    );

    await res.setTags(tagIds || [], { transaction });
    return res ? res.get({ plain: true }) : null;
  }

  /**
   * 超级管理员审核文章（通过 -> status=1 已发布；驳回 -> status=4 已驳回并落库原因 + 推送站内通知）
   */
  async reviewArticle(id, { action, remark = '' }, operator) {
    const article = await Article.findByPk(String(id), {
      attributes: ['id', 'userId', 'title', 'status', 'publishedAt']
    });
    if (!article) return null;

    const now = new Date();
    const isApprove = action === 'approve';
    const nextStatus = isApprove ? 1 : 4;
    const trimmedRemark = String(remark || '').trim() || null;

    await Article.update(
      {
        status: nextStatus,
        reviewRemark: trimmedRemark,
        reviewedBy: String(operator.userId),
        reviewedAt: now,
        ...(isApprove && !article.publishedAt ? { publishedAt: now } : {})
      },
      { where: { id: String(id) } }
    );

    if (article.userId) {
      const titleText = isApprove
        ? `文章审核通过：《${article.title}》`
        : `文章审核未通过：《${article.title}》`;
      const contentText = isApprove
        ? trimmedRemark
          ? `你的文章已通过审核并正式发布。审核备注：${trimmedRemark}`
          : '你的文章已通过审核并正式发布，快去看看吧！'
        : `你的文章未通过审核，请修改后重新提交。驳回原因：${trimmedRemark || '内容不符合发布规范'}`;

      void notificationService.createNotification({
        fromUserId: operator.userId,
        toUserId: String(article.userId),
        articleId: String(article.id),
        type: notificationService.NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT,
        title: titleText,
        content: contentText,
        targetType: notificationService.TARGET_TYPE.ARTICLE,
        targetId: String(article.id),
        extra: {
          reviewAction: action,
          reviewRemark: trimmedRemark,
          articleTitle: article.title
        }
      });
    }

    return {
      id: String(article.id),
      status: nextStatus,
      reviewRemark: trimmedRemark,
      reviewedBy: String(operator.userId),
      reviewedAt: now
    };
  }

  /**
   * 校验并返回存在的文章 ID 集合
   *
   * @param {string[]} articleIds 文章雪花 ID 数组
   * @param {import('sequelize').Transaction} [transaction] 可选事务对象
   * @returns {Promise<Array<{ id: string }>>}
   */
  async getExistingArticleIds(articleIds, transaction) {
    const rows = await Article.findAll({
      where: { id: articleIds },
      attributes: ['id'],
      transaction
    });
    return rows.map((row) => row.get({ plain: true }));
  }
}

module.exports = new ArticleService();
