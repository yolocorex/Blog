/**
 * @fileoverview 用户关注关系与公开资料卡领域服务（FollowService）
 * @description
 *   - 高并发统计：采用单次分组 SQL 聚合批量获取多用户的已发布文章数、粉丝数、关注数，根绝列表 N+1 查询；
 *   - 并发幂等关注：使用 PostgreSQL `ON CONFLICT DO NOTHING`（TypeORM `.orIgnore()`）处理高并发双击关注；
 *   - 低耦合事件驱动：首次关注成功后通过 `DomainEventBus.emitAsync('notification.dispatch', ...)` 异步发送站内信，
 *     与 `NotificationModule` 零直接依赖。
 */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import {
  ArticleEntity,
  FriendRequestEntity,
  FriendshipEntity,
  RoleEntity,
  UserEntity,
  UserFollowEntity
} from '../../database/entities';

export interface UserCreationAndFollowStats {
  readonly articleCount: number;
  readonly totalViews: number;
  readonly followerCount: number;
  readonly followingCount: number;
}

export interface UserBriefFollowStats {
  articleCount: number;
  followerCount: number;
  followingCount: number;
}

@Injectable()
export class FollowService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(ArticleEntity)
    private readonly articleRepo: Repository<ArticleEntity>,
    @InjectRepository(UserFollowEntity)
    private readonly followRepo: Repository<UserFollowEntity>,
    @InjectRepository(FriendshipEntity)
    private readonly friendshipRepo: Repository<FriendshipEntity>,
    @InjectRepository(FriendRequestEntity)
    private readonly friendRequestRepo: Repository<FriendRequestEntity>,
    private readonly eventBus: DomainEventBus
  ) {}

  /**
   * 统计单个用户的创作与社交指标（已发布文章数、累计阅读量、粉丝数、关注数）
   *
   * @param userId 目标用户雪花 ID
   * @returns 聚合统计快照
   */
  public async getUserStats(userId: EntityId): Promise<UserCreationAndFollowStats> {
    const uid = String(userId);
    const [articleAgg, followerCount, followingCount] = await Promise.all([
      this.articleRepo
        .createQueryBuilder('a')
        .select('COUNT(a.id)', 'articleCount')
        .addSelect('COALESCE(SUM(a.view_count), 0)', 'totalViews')
        .where('a.user_id = :uid AND a.status = 1', { uid })
        .getRawOne<{ articleCount?: string; totalViews?: string }>(),
      this.followRepo.count({ where: { followingId: uid } }),
      this.followRepo.count({ where: { followerId: uid } })
    ]);

    return {
      articleCount: Number(articleAgg?.articleCount || 0),
      totalViews: Number(articleAgg?.totalViews || 0),
      followerCount: Number(followerCount || 0),
      followingCount: Number(followingCount || 0)
    };
  }

  /**
   * 批量聚合多用户的已发布文章数、粉丝数与关注数（供后台用户管理列表与关注列表零 N+1 渲染）
   *
   * @param userIds 用户雪花 ID 列表
   * @returns `Map<userId, UserBriefFollowStats>`
   */
  public async batchGetUserStats(
    userIds: readonly EntityId[]
  ): Promise<Map<EntityId, UserBriefFollowStats>> {
    const ids = Array.from(new Set((userIds || []).map(String).filter(Boolean)));
    const map = new Map<EntityId, UserBriefFollowStats>();
    if (ids.length === 0) return map;

    const [articleRows, followerRows, followingRows] = await Promise.all([
      this.articleRepo
        .createQueryBuilder('a')
        .select('a.user_id', 'userId')
        .addSelect('COUNT(a.id)', 'cnt')
        .where('a.user_id IN (:...ids) AND a.status = 1', { ids })
        .groupBy('a.user_id')
        .getRawMany<{ userId: string; cnt: string }>(),
      this.followRepo
        .createQueryBuilder('f')
        .select('f.following_id', 'followingId')
        .addSelect('COUNT(f.id)', 'cnt')
        .where('f.following_id IN (:...ids)', { ids })
        .groupBy('f.following_id')
        .getRawMany<{ followingId: string; cnt: string }>(),
      this.followRepo
        .createQueryBuilder('f')
        .select('f.follower_id', 'followerId')
        .addSelect('COUNT(f.id)', 'cnt')
        .where('f.follower_id IN (:...ids)', { ids })
        .groupBy('f.follower_id')
        .getRawMany<{ followerId: string; cnt: string }>()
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
   * 获取指定用户的公开资料卡片（含角色头衔、创作统计及当前观察者是否已关注）
   *
   * @param targetUserId 目标用户雪花 ID
   * @param viewerUserId 当前登录用户雪花 ID（未登录传 `null`）
   * @throws {AppError} `40400` 目标用户不存在
   */
  public async getUserPublicCard(targetUserId: EntityId, viewerUserId: EntityId | null = null) {
    const tid = String(targetUserId);
    const userRow = await this.userRepo.findOne({
      select: ['id', 'username', 'avatar', 'bio', 'githubUrl', 'giteeUrl', 'roleId', 'createdAt'],
      where: { id: tid },
      relations: ['roleInfo']
    });

    if (!userRow) {
      throw AppError.notFound('目标用户不存在');
    }

    const isSelf = Boolean(viewerUserId && String(viewerUserId) === tid);
    const vid = viewerUserId ? String(viewerUserId) : null;
    const lowHigh =
      vid && !isSelf
        ? BigInt(vid) < BigInt(tid)
          ? { userLowId: vid, userHighId: tid }
          : { userLowId: tid, userHighId: vid }
        : null;

    const [stats, followRecord, friendshipRecord, pendingRequestRecord] = await Promise.all([
      this.getUserStats(tid),
      vid && !isSelf
        ? this.followRepo.findOne({
            select: ['id'],
            where: { followerId: vid, followingId: tid }
          })
        : Promise.resolve(null),
      lowHigh
        ? this.friendshipRepo.findOne({
            select: ['id'],
            where: lowHigh
          })
        : Promise.resolve(null),
      vid && !isSelf
        ? this.friendRequestRepo.findOne({
            select: ['id', 'fromUserId', 'toUserId'],
            where: [
              { fromUserId: vid, toUserId: tid, status: 0 },
              { fromUserId: tid, toUserId: vid, status: 0 }
            ]
          })
        : Promise.resolve(null)
    ]);

    let friendRelation: 'self' | 'friend' | 'pending_sent' | 'pending_received' | 'none' = isSelf
      ? 'self'
      : 'none';
    let pendingRequestId: EntityId | null = null;
    if (!isSelf && vid) {
      if (friendshipRecord) {
        friendRelation = 'friend';
      } else if (pendingRequestRecord) {
        pendingRequestId = String(pendingRequestRecord.id);
        friendRelation =
          String(pendingRequestRecord.fromUserId) === vid ? 'pending_sent' : 'pending_received';
      }
    }

    return {
      id: String(userRow.id),
      username: userRow.username,
      avatar: userRow.avatar || '',
      bio: userRow.bio || '',
      githubUrl: userRow.githubUrl || '',
      giteeUrl: userRow.giteeUrl || '',
      roleName: userRow.roleInfo?.name || '普通用户',
      roleCode: userRow.roleInfo?.code || 'user',
      createdAt: userRow.createdAt,
      ...stats,
      isFollowing: Boolean(followRecord),
      isSelf,
      friendRelation,
      pendingRequestId
    };
  }

  /**
   * 关注指定用户（禁止自关，利用 PostgreSQL 唯一冲突忽略保证并发幂等，首次关注异步触发站内通知）
   *
   * @param followerOperator 当前已认证操作者声明
   * @param targetUserId 被关注的目标用户雪花 ID
   */
  public async followUser(
    followerOperator: Pick<AuthUserClaims, 'userId' | 'username'>,
    targetUserId: EntityId
  ) {
    const followerId = String(followerOperator.userId);
    const followingId = String(targetUserId);
    if (followerId === followingId) {
      throw AppError.business('不能关注自己');
    }

    const target = await this.userRepo.findOne({
      select: ['id', 'username'],
      where: { id: followingId }
    });
    if (!target) {
      throw AppError.notFound('目标用户不存在');
    }

    const existing = await this.followRepo.findOne({
      select: ['id'],
      where: { followerId, followingId }
    });

    let newlyCreated = false;
    if (!existing) {
      const entity = this.followRepo.create({ followerId, followingId });
      const insertRes = await this.followRepo
        .createQueryBuilder()
        .insert()
        .into(UserFollowEntity)
        .values(entity)
        .orIgnore()
        .returning(['id'])
        .execute();
      newlyCreated = Array.isArray(insertRes.raw) && insertRes.raw.length > 0;
    }

    if (newlyCreated) {
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId: followerId,
        toUserId: followingId,
        type: NOTIFICATION_TYPE.FOLLOW_USER,
        title: `${followerOperator.username || '有用户'} 关注了你`,
        content: '快去看看 TA 的主页或发条私信打个招呼吧',
        targetType: NOTIFICATION_TARGET_TYPE.USER,
        targetId: followerId,
        extra: { followerId, followerUsername: followerOperator.username || '' }
      });
    }

    const followerCount = await this.followRepo.count({ where: { followingId } });
    return { followingId, isFollowing: true, followerCount };
  }

  /**
   * 取消关注指定用户（天然幂等）
   */
  public async unfollowUser(followerUserId: EntityId, targetUserId: EntityId) {
    const followerId = String(followerUserId);
    const followingId = String(targetUserId);

    await this.followRepo.delete({ followerId, followingId });
    const followerCount = await this.followRepo.count({ where: { followingId } });
    return { followingId, isFollowing: false, followerCount };
  }

  /**
   * 分页查询当前用户的「我的关注」或「我的粉丝」列表（支持用户名关键词过滤与互关判定，零 N+1）
   */
  public async listUserFollows(
    currentUserId: EntityId,
    params: {
      type?: 'following' | 'followers';
      pageNum?: number | string;
      pageSize?: number | string;
      keyword?: string;
    } = {}
  ) {
    const uid = String(currentUserId);
    const isFollowingTab = params.type !== 'followers';
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: params.pageNum, pageSize: params.pageSize },
      { defaultSize: 15, maxSize: 50 }
    );

    const trimmedKw = String(params.keyword || '').trim();
    const qb = this.followRepo.createQueryBuilder('f');

    if (isFollowingTab) {
      qb.innerJoinAndSelect('f.following', 'peer').where('f.follower_id = :uid', { uid });
    } else {
      qb.innerJoinAndSelect('f.follower', 'peer').where('f.following_id = :uid', { uid });
    }

    qb.leftJoinAndMapOne('peer.roleInfo', RoleEntity, 'role', 'role.id = peer.role_id');

    if (trimmedKw) {
      qb.andWhere('peer.username ILIKE :kw', { kw: buildContainsLikePattern(trimmedKw) });
    }

    qb.orderBy('f.createdAt', 'DESC').addOrderBy('f.id', 'DESC').skip(offset).take(limit);

    const [[rows, count], followingTotal, followersTotal] = await Promise.all([
      qb.getManyAndCount(),
      this.followRepo.count({ where: { followerId: uid } }),
      this.followRepo.count({ where: { followingId: uid } })
    ]);

    const peerIds = rows.map((r) => String(isFollowingTab ? r.followingId : r.followerId));

    const [reverseRows, statsMap] = await Promise.all([
      peerIds.length > 0
        ? this.followRepo.find({
            select: ['followerId', 'followingId'],
            where: isFollowingTab
              ? { followerId: In(peerIds), followingId: uid }
              : { followerId: uid, followingId: In(peerIds) }
          })
        : Promise.resolve([]),
      this.batchGetUserStats(peerIds)
    ]);

    const reverseSet = new Set(
      reverseRows.map((r) => String(isFollowingTab ? r.followerId : r.followingId))
    );

    const list = rows.map((row) => {
      const targetUser = (isFollowingTab ? row.following : row.follower)!;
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
        followedAt: row.createdAt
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
