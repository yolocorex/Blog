/*
 * @Description: 用户关注关系与公开资料卡领域服务（防自关、幂等关注/取关、关注站内通知与批量统计聚合）
 */
const { Op, Sequelize } = require('sequelize');
const {
  user: User,
  role: Role,
  article: Article,
  userFollow: UserFollow
} = require('../model/index');
const { AppError } = require('../common/AppError');
const { parsePagination } = require('../common/pagination');
const notificationService = require('./notification.service');

class FollowService {
  /**
   * 统计单个用户的创作与关注数据（已发布文章数、累计阅读数、粉丝数、关注数）
   */
  async getUserStats(userId) {
    const uid = String(userId);
    const [articleAgg, followerCount, followingCount] = await Promise.all([
      Article.findOne({
        attributes: [
          [Sequelize.fn('COUNT', Sequelize.col('id')), 'articleCount'],
          [Sequelize.literal('COALESCE(SUM(view_count), 0)'), 'totalViews']
        ],
        where: { userId: uid, status: 1 },
        raw: true
      }),
      UserFollow.count({ where: { followingId: uid } }),
      UserFollow.count({ where: { followerId: uid } })
    ]);

    return {
      articleCount: Number(articleAgg?.articleCount || 0),
      totalViews: Number(articleAgg?.totalViews || 0),
      followerCount: Number(followerCount || 0),
      followingCount: Number(followingCount || 0)
    };
  }

  /**
   * 批量聚合多用户的文章数、粉丝数与关注数（供后台用户管理列表零 N+1 展示）
   */
  async batchGetUserStats(userIds) {
    const ids = [...new Set((userIds || []).map(String).filter(Boolean))];
    const map = new Map();
    if (ids.length === 0) return map;

    const [articleRows, followerRows, followingRows] = await Promise.all([
      Article.findAll({
        attributes: ['userId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']],
        where: { userId: { [Op.in]: ids }, status: 1 },
        group: ['userId'],
        raw: true
      }),
      UserFollow.findAll({
        attributes: ['followingId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']],
        where: { followingId: { [Op.in]: ids } },
        group: ['followingId'],
        raw: true
      }),
      UserFollow.findAll({
        attributes: ['followerId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']],
        where: { followerId: { [Op.in]: ids } },
        group: ['followerId'],
        raw: true
      })
    ]);

    for (const id of ids) {
      map.set(id, { articleCount: 0, followerCount: 0, followingCount: 0 });
    }
    for (const row of articleRows) {
      const entry = map.get(String(row.userId));
      if (entry) entry.articleCount = Number(row.cnt || 0);
    }
    for (const row of followerRows) {
      const entry = map.get(String(row.followingId));
      if (entry) entry.followerCount = Number(row.cnt || 0);
    }
    for (const row of followingRows) {
      const entry = map.get(String(row.followerId));
      if (entry) entry.followingCount = Number(row.cnt || 0);
    }
    return map;
  }

  /**
   * 获取指定用户的公开资料卡（含文章/阅读/粉丝统计及当前登录用户是否已关注）
   */
  async getUserPublicCard(targetUserId, viewerUserId = null) {
    const tid = String(targetUserId);
    const userRow = await User.findByPk(tid, {
      attributes: [
        'id',
        'username',
        'avatar',
        'bio',
        'githubUrl',
        'giteeUrl',
        'roleId',
        'createdAt'
      ],
      include: [
        {
          model: Role,
          as: 'roleInfo',
          attributes: ['id', 'code', 'name', 'level'],
          required: false
        }
      ]
    });
    if (!userRow) {
      throw AppError.notFound('目标用户不存在');
    }

    const plain = userRow.get({ plain: true });
    const [stats, followRecord] = await Promise.all([
      followService.getUserStats(tid),
      viewerUserId && String(viewerUserId) !== tid
        ? UserFollow.findOne({
            attributes: ['id'],
            where: { followerId: String(viewerUserId), followingId: tid }
          })
        : Promise.resolve(null)
    ]);

    return {
      id: String(plain.id),
      username: plain.username,
      avatar: plain.avatar || '',
      bio: plain.bio || '',
      githubUrl: plain.githubUrl || '',
      giteeUrl: plain.giteeUrl || '',
      roleName: plain.roleInfo?.name || '普通用户',
      roleCode: plain.roleInfo?.code || 'user',
      createdAt: plain.createdAt,
      ...stats,
      isFollowing: Boolean(followRecord),
      isSelf: Boolean(viewerUserId && String(viewerUserId) === tid)
    };
  }

  /**
   * 关注指定用户（禁止自关，并发唯一键冲突自动幂等，首次关注推送站内通知）
   */
  async followUser(followerOperator, targetUserId) {
    const followerId = String(followerOperator.userId);
    const followingId = String(targetUserId);
    if (followerId === followingId) {
      throw AppError.business('不能关注自己');
    }

    const target = await User.findByPk(followingId, { attributes: ['id', 'username'] });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }

    let newlyCreated = false;
    try {
      const [, created] = await UserFollow.findOrCreate({
        where: { followerId, followingId },
        defaults: { followerId, followingId }
      });
      newlyCreated = created;
    } catch (err) {
      if (err?.name !== 'SequelizeUniqueConstraintError') {
        throw err;
      }
    }

    if (newlyCreated) {
      void notificationService.createNotification({
        fromUserId: followerId,
        toUserId: followingId,
        type: notificationService.NOTIFICATION_TYPE.FOLLOW_USER,
        title: `${followerOperator.username || '有用户'} 关注了你`,
        content: '快去看看 TA 的主页或发条私信打个招呼吧',
        targetType: notificationService.TARGET_TYPE.USER,
        targetId: followerId,
        extra: { followerId, followerUsername: followerOperator.username || '' }
      });
    }

    const followerCount = await UserFollow.count({ where: { followingId } });
    return { followingId, isFollowing: true, followerCount };
  }

  /**
   * 取消关注指定用户（幂等）
   */
  async unfollowUser(followerUserId, targetUserId) {
    const followerId = String(followerUserId);
    const followingId = String(targetUserId);

    await UserFollow.destroy({
      where: { followerId, followingId }
    });

    const followerCount = await UserFollow.count({ where: { followingId } });
    return { followingId, isFollowing: false, followerCount };
  }

  /**
   * 分页查询当前用户的「我的关注」或「我的粉丝」列表（支持用户名关键词过滤、互关标记与创作/粉丝统计，零 N+1）
   */
  async listUserFollows(
    currentUserId,
    { type = 'following', pageNum = 1, pageSize = 15, keyword = '' } = {}
  ) {
    const uid = String(currentUserId);
    const isFollowingTab = type !== 'followers';
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 15, maxSize: 50 });

    const trimmedKw = String(keyword || '').trim();
    const userAlias = isFollowingTab ? 'following' : 'follower';
    const whereFollow = isFollowingTab ? { followerId: uid } : { followingId: uid };
    const userWhere = trimmedKw ? { username: { [Op.like]: `%${trimmedKw}%` } } : undefined;

    const [{ count, rows }, followingTotal, followersTotal] = await Promise.all([
      UserFollow.findAndCountAll({
        where: whereFollow,
        include: [
          {
            model: User,
            as: userAlias,
            attributes: ['id', 'username', 'avatar', 'bio', 'roleId'],
            include: [
              { model: Role, as: 'roleInfo', attributes: ['id', 'code', 'name'], required: false }
            ],
            where: userWhere,
            required: true
          }
        ],
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC']
        ],
        offset,
        limit
      }),
      UserFollow.count({ where: { followerId: uid } }),
      UserFollow.count({ where: { followingId: uid } })
    ]);

    const peerIds = rows.map((r) => String(isFollowingTab ? r.followingId : r.followerId));

    // 批量查出双向关注关系（计算互相关注 isMutual / 是否已关注 isFollowing）与统计数
    const [reverseRows, statsMap] = await Promise.all([
      peerIds.length > 0
        ? UserFollow.findAll({
            attributes: ['followerId', 'followingId'],
            where: isFollowingTab
              ? { followerId: { [Op.in]: peerIds }, followingId: uid }
              : { followerId: uid, followingId: { [Op.in]: peerIds } },
            raw: true
          })
        : Promise.resolve([]),
      followService.batchGetUserStats(peerIds)
    ]);

    const reverseSet = new Set(
      reverseRows.map((r) => String(isFollowingTab ? r.followerId : r.followingId))
    );

    const list = rows.map((row) => {
      const plain = row.get({ plain: true });
      const targetUser = plain[userAlias];
      const peerId = String(targetUser.id);
      const stats = statsMap.get(peerId) || {
        articleCount: 0,
        followerCount: 0,
        followingCount: 0
      };
      const isFollowing = isFollowingTab ? true : reverseSet.has(peerId);
      const isMutual = isFollowingTab ? reverseSet.has(peerId) : isFollowing;

      return {
        id: peerId,
        username: targetUser.username,
        avatar: targetUser.avatar || '',
        bio: targetUser.bio || '',
        roleName: targetUser.roleInfo?.name || '普通用户',
        articleCount: stats.articleCount,
        followerCount: stats.followerCount,
        isFollowing,
        isMutual,
        followedAt: plain.createdAt
      };
    });

    return {
      list,
      total: count,
      followingTotal: Number(followingTotal || 0),
      followersTotal: Number(followersTotal || 0),
      pageNum: safePage,
      pageSize: safeSize
    };
  }
}

const followService = new FollowService();
module.exports = followService;
