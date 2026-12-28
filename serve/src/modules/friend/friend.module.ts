/**
 * @fileoverview 企业级双向确认好友模块（FriendModule）
 * @description
 *   核心数据不变量与高并发保障：
 *   1. **规范对单行存储（Canonical Pair）**：通过 `BigInt` 严格排序保证 `userLowId < userHighId` 唯一约束；
 *   2. **部分唯一索引防重复申请**：同一对 `from -> to` 在 `status = 0`（pending）下最多存在一条待处理记录；
 *   3. **双向申请自动撮合**：当 B 申请加 A 且 A 已存在向 B 发出的 pending 申请时，在同一短事务内自动建立好友关系；
 *   4. **低耦合异步通知**：所有站内信与 WebSocket 推送严格在主事务提交后通过 `DomainEventBus.emitAsync` 派发；
 *   5. **开放私聊兼容**：好友关系与一对一私聊（`DmModule`）独立并存，非好友用户仍可自由发起私聊。
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';
import { Brackets, In, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import { CurrentUser, RateLimit, ResponseMessage } from '../../common/decorators';
import { IsSnowflakeId, PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { FriendRequestEntity, FriendshipEntity, UserEntity } from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { BanSecurityService } from '../../infra/ban-security.service';

export const FRIEND_REQUEST_STATUS = Object.freeze({
  PENDING: 0,
  ACCEPTED: 1,
  REJECTED: 2,
  CANCELED: 3
} as const);

export type FriendRelationStatus = 'self' | 'friend' | 'pending_sent' | 'pending_received' | 'none';

/**
 * 纯函数：使用 64-bit `BigInt` 严格比较规范化好友双方雪花 ID，确保 `userLowId < userHighId`
 *
 * @throws {AppError} `42200` 当双方为同一用户时拒绝自加好友
 */
export function canonicalFriendPair(
  userIdA: EntityId,
  userIdB: EntityId
): { userLowId: EntityId; userHighId: EntityId } {
  const a = BigInt(String(userIdA));
  const b = BigInt(String(userIdB));
  if (a === b) {
    throw AppError.business('不能添加自己为好友');
  }
  return a < b
    ? { userLowId: String(a), userHighId: String(b) }
    : { userLowId: String(b), userHighId: String(a) };
}

/**
 * 纯函数：根据好友记录与待处理申请精准推导当前观察者对目标用户的关系枚举
 */
export function resolveFriendRelation(
  viewerUserId: EntityId,
  targetUserId: EntityId,
  hasFriendship: boolean,
  pendingRequest?: { id: EntityId; fromUserId: EntityId; toUserId: EntityId } | null
): { status: FriendRelationStatus; pendingRequestId: EntityId | null } {
  const vid = String(viewerUserId);
  const tid = String(targetUserId);
  if (vid === tid) {
    return { status: 'self', pendingRequestId: null };
  }
  if (hasFriendship) {
    return { status: 'friend', pendingRequestId: null };
  }
  if (pendingRequest) {
    if (String(pendingRequest.fromUserId) === vid && String(pendingRequest.toUserId) === tid) {
      return { status: 'pending_sent', pendingRequestId: String(pendingRequest.id) };
    }
    if (String(pendingRequest.fromUserId) === tid && String(pendingRequest.toUserId) === vid) {
      return { status: 'pending_received', pendingRequestId: String(pendingRequest.id) };
    }
  }
  return { status: 'none', pendingRequestId: null };
}

const EXACT_EMAIL_QUERY_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * 纯函数：判断搜索关键词是否为完整邮箱格式（仅完整邮箱才允许做全等匹配，严禁子串模糊匹配枚举私密邮箱）
 */
export function isExactEmailQuery(keyword: string): boolean {
  const trimmed = String(keyword || '').trim();
  return trimmed.length <= 64 && EXACT_EMAIL_QUERY_REGEX.test(trimmed);
}

export class ListFriendsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(64)
  keyword?: string = '';
}

export class SearchFriendUsersQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(64)
  keyword?: string = '';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 12;
}

export class ListFriendRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['received', 'sent'])
  box?: 'received' | 'sent' = 'received';

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt({ message: 'status 必须为整数' })
  @IsIn([0, 1, 2, 3], { message: 'status 只能为 0/1/2/3' })
  status?: number;
}

export class CreateFriendRequestDto {
  @IsSnowflakeId({ message: 'targetUserId 必须是合法的雪花 ID' })
  targetUserId!: EntityId;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(200, { message: '验证附言最多 200 字' })
  message?: string = '';
}

export class UpdateFriendRemarkDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString({ message: '备注名必须是字符串' })
  @MaxLength(32, { message: '备注名最多 32 个字符' })
  remark!: string;
}

@Injectable()
export class FriendService {
  constructor(
    @InjectRepository(FriendshipEntity)
    private readonly friendshipRepo: Repository<FriendshipEntity>,
    @InjectRepository(FriendRequestEntity)
    private readonly requestRepo: Repository<FriendRequestEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly transactionService: TransactionService,
    private readonly banSecurityService: BanSecurityService,
    private readonly eventBus: DomainEventBus
  ) {}

  /**
   * 统计当前用户收到的有效待处理好友申请数（自动排除已被软删除的申请人，防止幽灵红点）
   */
  private async countActivePendingReceived(uid: string): Promise<number> {
    return this.requestRepo
      .createQueryBuilder('r')
      .innerJoin('r.fromUser', 'fromUser')
      .where('r.to_user_id = :uid AND r.status = :pending', {
        uid,
        pending: FRIEND_REQUEST_STATUS.PENDING
      })
      .getCount();
  }

  /**
   * 批量查询当前用户与一批目标用户的好友关系状态（零 N+1）
   */
  public async batchGetRelations(
    viewerUserId: EntityId,
    targetUserIds: readonly EntityId[]
  ): Promise<Map<EntityId, { status: FriendRelationStatus; pendingRequestId: EntityId | null }>> {
    const vid = String(viewerUserId);
    const targets = Array.from(new Set(targetUserIds.map(String).filter(Boolean)));
    const result = new Map<
      EntityId,
      { status: FriendRelationStatus; pendingRequestId: EntityId | null }
    >();
    if (targets.length === 0) return result;

    const otherIds = targets.filter((id) => id !== vid);
    if (otherIds.length === 0) {
      result.set(vid, { status: 'self', pendingRequestId: null });
      return result;
    }

    const [friendRows, pendingRows] = await Promise.all([
      this.friendshipRepo
        .createQueryBuilder('f')
        .select(['f.userLowId', 'f.userHighId'])
        .where(
          new Brackets((qb) => {
            qb.where('(f.user_low_id = :vid AND f.user_high_id IN (:...otherIds))', {
              vid,
              otherIds
            }).orWhere('(f.user_high_id = :vid AND f.user_low_id IN (:...otherIds))', {
              vid,
              otherIds
            });
          })
        )
        .getMany(),
      this.requestRepo
        .createQueryBuilder('r')
        .innerJoin('r.fromUser', 'fromUser')
        .innerJoin('r.toUser', 'toUser')
        .select(['r.id', 'r.fromUserId', 'r.toUserId'])
        .where('r.status = :pending', { pending: FRIEND_REQUEST_STATUS.PENDING })
        .andWhere(
          new Brackets((qb) => {
            qb.where('(r.from_user_id = :vid AND r.to_user_id IN (:...otherIds))', {
              vid,
              otherIds
            }).orWhere('(r.to_user_id = :vid AND r.from_user_id IN (:...otherIds))', {
              vid,
              otherIds
            });
          })
        )
        .getMany()
    ]);

    const friendSet = new Set<string>();
    for (const row of friendRows) {
      const peerId = String(row.userLowId) === vid ? String(row.userHighId) : String(row.userLowId);
      friendSet.add(peerId);
    }

    const pendingMap = new Map<
      string,
      { id: EntityId; fromUserId: EntityId; toUserId: EntityId }
    >();
    for (const req of pendingRows) {
      const peerId = String(req.fromUserId) === vid ? String(req.toUserId) : String(req.fromUserId);
      pendingMap.set(peerId, {
        id: String(req.id),
        fromUserId: String(req.fromUserId),
        toUserId: String(req.toUserId)
      });
    }

    for (const tid of targets) {
      result.set(
        tid,
        resolveFriendRelation(vid, tid, friendSet.has(tid), pendingMap.get(tid) ?? null)
      );
    }
    return result;
  }

  /**
   * 查询单个目标用户与当前用户的好友关系状态
   */
  public async getRelation(viewerUserId: EntityId, targetUserId: EntityId) {
    const tid = String(targetUserId);
    const map = await this.batchGetRelations(viewerUserId, [tid]);
    return {
      userId: tid,
      ...(map.get(tid) ?? { status: 'none' as FriendRelationStatus, pendingRequestId: null })
    };
  }

  /**
   * 分页查询我的好友列表（支持按备注名或对方用户名搜索）
   */
  public async listFriends(userId: EntityId, query: ListFriendsQueryDto = {}) {
    const uid = String(userId);
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 12, maxSize: 50 }
    );
    const kw = query.keyword?.trim() || '';

    const qb = this.friendshipRepo
      .createQueryBuilder('f')
      .innerJoin('f.userLow', 'uLow')
      .addSelect(['uLow.id', 'uLow.username', 'uLow.avatar', 'uLow.bio'])
      .innerJoin('f.userHigh', 'uHigh')
      .addSelect(['uHigh.id', 'uHigh.username', 'uHigh.avatar', 'uHigh.bio'])
      .where('(f.user_low_id = :uid OR f.user_high_id = :uid)', { uid });

    if (kw) {
      const likeKw = buildContainsLikePattern(kw);
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where(
              '(f.user_low_id = :uid AND (f.remark_by_low ILIKE :likeKw OR uHigh.username ILIKE :likeKw))',
              { uid, likeKw }
            )
            .orWhere(
              '(f.user_high_id = :uid AND (f.remark_by_high ILIKE :likeKw OR uLow.username ILIKE :likeKw))',
              { uid, likeKw }
            );
        })
      );
    }

    qb.orderBy('f.createdAt', 'DESC').addOrderBy('f.id', 'DESC').skip(offset).take(limit);

    const [[rows, total], pendingReceivedCount] = await Promise.all([
      qb.getManyAndCount(),
      this.countActivePendingReceived(uid)
    ]);

    const list = rows
      .map((row) => {
        const isLow = String(row.userLowId) === uid;
        const peer = isLow ? row.userHigh : row.userLow;
        if (!peer) return null;
        return {
          friendshipId: String(row.id),
          userId: String(peer.id),
          username: peer.username,
          avatar: peer.avatar || '',
          bio: peer.bio || '',
          remark: isLow ? row.remarkByLow || '' : row.remarkByHigh || '',
          becameFriendAt: row.createdAt
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      list,
      total,
      pendingReceivedCount,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 按用户名或邮箱搜索可添加用户并批量附带好友关系态
   */
  public async searchUsers(userId: EntityId, query: SearchFriendUsersQueryDto = {}) {
    const uid = String(userId);
    const kw = query.keyword?.trim() || '';
    const limit = Math.min(20, Math.max(1, Number(query.limit) || 12));

    const qb = this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.username', 'u.avatar', 'u.bio'])
      .where('u.id <> :uid', { uid });

    if (kw) {
      const likeKw = buildContainsLikePattern(kw);
      if (isExactEmailQuery(kw)) {
        qb.andWhere('(u.username ILIKE :likeKw OR LOWER(u.email) = LOWER(:exactEmail))', {
          likeKw,
          exactEmail: kw
        });
      } else {
        qb.andWhere('u.username ILIKE :likeKw', { likeKw });
      }
    }

    qb.orderBy('u.createdAt', 'DESC').take(limit);
    const users = await qb.getMany();
    const relationMap = await this.batchGetRelations(
      uid,
      users.map((u) => String(u.id))
    );

    return users.map((u) => {
      const id = String(u.id);
      const rel = relationMap.get(id) ?? {
        status: 'none' as FriendRelationStatus,
        pendingRequestId: null
      };
      return {
        id,
        username: u.username,
        avatar: u.avatar || '',
        bio: u.bio || '',
        relationStatus: rel.status,
        pendingRequestId: rel.pendingRequestId
      };
    });
  }

  /**
   * 分页查询好友申请（收到的 / 发出的）
   */
  public async listRequests(userId: EntityId, query: ListFriendRequestsQueryDto = {}) {
    const uid = String(userId);
    const box = query.box === 'sent' ? 'sent' : 'received';
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 12, maxSize: 50 }
    );

    const qb = this.requestRepo
      .createQueryBuilder('r')
      .innerJoin('r.fromUser', 'fromUser')
      .addSelect(['fromUser.id', 'fromUser.username', 'fromUser.avatar', 'fromUser.bio'])
      .innerJoin('r.toUser', 'toUser')
      .addSelect(['toUser.id', 'toUser.username', 'toUser.avatar', 'toUser.bio'])
      .where(box === 'received' ? 'r.to_user_id = :uid' : 'r.from_user_id = :uid', { uid });

    if (query.status !== undefined) {
      qb.andWhere('r.status = :status', { status: Number(query.status) });
    }

    qb.orderBy('r.status', 'ASC')
      .addOrderBy('r.createdAt', 'DESC')
      .addOrderBy('r.id', 'DESC')
      .skip(offset)
      .take(limit);

    const [[rows, total], pendingReceivedCount] = await Promise.all([
      qb.getManyAndCount(),
      this.countActivePendingReceived(uid)
    ]);

    const list = rows.map((r) => {
      const peer = box === 'received' ? r.fromUser : r.toUser;
      return {
        id: String(r.id),
        fromUserId: String(r.fromUserId),
        toUserId: String(r.toUserId),
        message: r.message || '',
        status: r.status,
        handledAt: r.handledAt,
        createdAt: r.createdAt,
        peerUser: peer
          ? {
              id: String(peer.id),
              username: peer.username,
              avatar: peer.avatar || '',
              bio: peer.bio || ''
            }
          : null
      };
    });

    return {
      box,
      list,
      total,
      pendingReceivedCount,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 发起好友申请（支持双向 pending 自动撮合与部分唯一索引并发防重）
   */
  public async sendRequest(operator: AuthUserClaims, dto: CreateFriendRequestDto) {
    await this.banSecurityService.assertUserNotBanned(operator.userId, '发送好友申请');

    const fromUserId = String(operator.userId);
    const toUserId = String(dto.targetUserId);
    const { userLowId, userHighId } = canonicalFriendPair(fromUserId, toUserId);
    const cleanMsg = (dto.message || '').trim().slice(0, 200);

    const targetUser = await this.userRepo.findOne({
      select: ['id', 'username'],
      where: { id: toUserId }
    });
    if (!targetUser) {
      throw AppError.notFound('目标用户不存在');
    }

    let autoAccepted = false;
    let requestId = '';
    let outcomeStatus: number = FRIEND_REQUEST_STATUS.PENDING;

    await this.transactionService.runInTransaction(async (manager) => {
      const fsRepo = manager.getRepository(FriendshipEntity);
      const reqRepo = manager.getRepository(FriendRequestEntity);

      const existingFriendship = await fsRepo.findOne({
        select: ['id'],
        where: { userLowId, userHighId }
      });
      if (existingFriendship) {
        throw AppError.conflict('你们已经是好友了');
      }

      // 1. 双向申请自动撮合：对方已向我发起 pending 申请，直接通过并建立好友关系
      const reversePending = await reqRepo.findOne({
        where: {
          fromUserId: toUserId,
          toUserId: fromUserId,
          status: FRIEND_REQUEST_STATUS.PENDING
        },
        lock: { mode: 'pessimistic_write' }
      });

      if (reversePending) {
        reversePending.status = FRIEND_REQUEST_STATUS.ACCEPTED;
        reversePending.handledAt = new Date();
        await reqRepo.save(reversePending);

        const friendship = fsRepo.create({ userLowId, userHighId });
        await fsRepo
          .createQueryBuilder()
          .insert()
          .into(FriendshipEntity)
          .values(friendship)
          .orIgnore()
          .execute();

        requestId = String(reversePending.id);
        outcomeStatus = FRIEND_REQUEST_STATUS.ACCEPTED;
        autoAccepted = true;
        return;
      }

      // 2. 检查是否已有我发出的 pending 申请
      const existingSent = await reqRepo.findOne({
        select: ['id'],
        where: {
          fromUserId,
          toUserId,
          status: FRIEND_REQUEST_STATUS.PENDING
        }
      });
      if (existingSent) {
        throw AppError.conflict('已发送过好友申请，请等待对方处理');
      }

      // 3. 写入新的 pending 申请（由 PostgreSQL 部分唯一索引 uk_friend_req_pending 最终兜底并发防重）
      const entity = reqRepo.create({
        fromUserId,
        toUserId,
        message: cleanMsg,
        status: FRIEND_REQUEST_STATUS.PENDING
      });
      const saved = await reqRepo.save(entity);
      requestId = String(saved.id);
    });

    if (autoAccepted) {
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId,
        toUserId,
        type: NOTIFICATION_TYPE.FRIEND_ACCEPTED,
        title: `${operator.username} 已同意你的好友申请`,
        content: '你们现在已经成为好友，快去打个招呼吧',
        targetType: NOTIFICATION_TARGET_TYPE.USER,
        targetId: fromUserId,
        extra: { friendUserId: fromUserId, requestId }
      });
    } else {
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId,
        toUserId,
        type: NOTIFICATION_TYPE.FRIEND_REQUEST,
        title: `${operator.username} 请求添加你为好友`,
        content: cleanMsg || '点击前往「站内信 · 好友」处理该申请',
        targetType: NOTIFICATION_TARGET_TYPE.USER,
        targetId: fromUserId,
        extra: { fromUserId, requestId }
      });
    }

    return {
      id: requestId,
      status: outcomeStatus,
      autoAccepted
    };
  }

  /**
   * 同意好友申请（仅接收方可操作）
   */
  public async acceptRequest(operator: AuthUserClaims, requestId: EntityId) {
    const uid = String(operator.userId);
    const rid = String(requestId);
    let applicantId: EntityId = '';

    await this.transactionService.runInTransaction(async (manager) => {
      const reqRepo = manager.getRepository(FriendRequestEntity);
      const fsRepo = manager.getRepository(FriendshipEntity);

      const req = await reqRepo.findOne({
        where: { id: rid },
        lock: { mode: 'pessimistic_write' }
      });
      if (!req) {
        throw AppError.notFound('好友申请不存在');
      }
      if (String(req.toUserId) !== uid) {
        throw AppError.forbidden('无权处理该好友申请');
      }
      if (req.status !== FRIEND_REQUEST_STATUS.PENDING) {
        throw AppError.business('该好友申请已处理，请勿重复操作');
      }

      applicantId = String(req.fromUserId);
      const activeApplicant = await manager.getRepository(UserEntity).findOne({
        select: ['id'],
        where: { id: applicantId }
      });
      if (!activeApplicant) {
        throw AppError.notFound('申请人账号不存在或已注销');
      }
      const { userLowId, userHighId } = canonicalFriendPair(uid, applicantId);

      req.status = FRIEND_REQUEST_STATUS.ACCEPTED;
      req.handledAt = new Date();
      await reqRepo.save(req);

      const friendship = fsRepo.create({ userLowId, userHighId });
      await fsRepo
        .createQueryBuilder()
        .insert()
        .into(FriendshipEntity)
        .values(friendship)
        .orIgnore()
        .execute();
    });

    if (applicantId) {
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId: uid,
        toUserId: applicantId,
        type: NOTIFICATION_TYPE.FRIEND_ACCEPTED,
        title: `${operator.username} 已同意你的好友申请`,
        content: '你们现在已经成为好友，快去发条消息吧',
        targetType: NOTIFICATION_TARGET_TYPE.USER,
        targetId: uid,
        extra: { friendUserId: uid, requestId: rid }
      });
    }

    return {
      requestId: rid,
      friendUserId: applicantId,
      status: FRIEND_REQUEST_STATUS.ACCEPTED
    };
  }

  /**
   * 拒绝好友申请（仅接收方可操作，使用条件原子更新消除并发审批覆盖竞态）
   */
  public async rejectRequest(operator: AuthUserClaims, requestId: EntityId) {
    const uid = String(operator.userId);
    const rid = String(requestId);
    const req = await this.requestRepo.findOne({
      select: ['id', 'toUserId', 'status'],
      where: { id: rid }
    });
    if (!req) {
      throw AppError.notFound('好友申请不存在');
    }
    if (String(req.toUserId) !== uid) {
      throw AppError.forbidden('无权处理该好友申请');
    }
    if (req.status !== FRIEND_REQUEST_STATUS.PENDING) {
      throw AppError.business('该好友申请已处理');
    }
    const updateRes = await this.requestRepo.update(
      { id: rid, toUserId: uid, status: FRIEND_REQUEST_STATUS.PENDING },
      { status: FRIEND_REQUEST_STATUS.REJECTED, handledAt: new Date() }
    );
    if ((updateRes.affected ?? 0) === 0) {
      throw AppError.business('该好友申请已处理，请刷新后重试');
    }

    return { requestId: rid, status: FRIEND_REQUEST_STATUS.REJECTED };
  }

  /**
   * 撤回自己发出的待处理好友申请（使用条件原子更新防止覆盖已通过的好友申请）
   */
  public async cancelRequest(operator: AuthUserClaims, requestId: EntityId) {
    const uid = String(operator.userId);
    const rid = String(requestId);
    const req = await this.requestRepo.findOne({
      select: ['id', 'fromUserId', 'status'],
      where: { id: rid }
    });
    if (!req) {
      throw AppError.notFound('好友申请不存在');
    }
    if (String(req.fromUserId) !== uid) {
      throw AppError.forbidden('仅申请人本人可撤回该申请');
    }
    if (req.status !== FRIEND_REQUEST_STATUS.PENDING) {
      throw AppError.business('仅待处理状态的好友申请可撤回');
    }
    const updateRes = await this.requestRepo.update(
      { id: rid, fromUserId: uid, status: FRIEND_REQUEST_STATUS.PENDING },
      { status: FRIEND_REQUEST_STATUS.CANCELED, handledAt: new Date() }
    );
    if ((updateRes.affected ?? 0) === 0) {
      throw AppError.business('该好友申请状态已变更，无法撤回');
    }

    return { requestId: rid, status: FRIEND_REQUEST_STATUS.CANCELED };
  }

  /**
   * 修改当前用户为指定好友设置的备注名
   */
  public async updateRemark(userId: EntityId, friendUserId: EntityId, remark: string) {
    const uid = String(userId);
    const { userLowId, userHighId } = canonicalFriendPair(uid, friendUserId);
    const cleanRemark = (remark || '').trim().slice(0, 32);

    const friendship = await this.friendshipRepo.findOne({
      where: { userLowId, userHighId }
    });
    if (!friendship) {
      throw AppError.notFound('对方还不是你的好友');
    }

    if (String(friendship.userLowId) === uid) {
      friendship.remarkByLow = cleanRemark;
    } else {
      friendship.remarkByHigh = cleanRemark;
    }
    await this.friendshipRepo.save(friendship);

    return {
      friendUserId: String(friendUserId),
      remark: cleanRemark
    };
  }

  /**
   * 解除好友关系（保留既有私聊历史记录）
   */
  public async removeFriend(userId: EntityId, friendUserId: EntityId) {
    const { userLowId, userHighId } = canonicalFriendPair(userId, friendUserId);
    const res = await this.friendshipRepo.delete({ userLowId, userHighId });
    if ((res.affected ?? 0) === 0) {
      throw AppError.notFound('好友关系不存在');
    }
    return {
      friendUserId: String(friendUserId),
      removed: true
    };
  }

  /**
   * 辅助方法：按 IDs 获取基础用户信息（保留可扩展导出）
   */
  public async findBriefUsers(ids: readonly EntityId[]) {
    if (!ids || ids.length === 0) return [];
    return this.userRepo.find({
      select: ['id', 'username', 'avatar', 'bio'],
      where: { id: In(ids.map(String)) }
    });
  }
}

@Controller('friends')
export class FriendController {
  constructor(private readonly friendService: FriendService) {}

  @Get()
  @ResponseMessage('获取好友列表成功')
  public async listFriends(
    @CurrentUser('userId') userId: EntityId,
    @Query() query: ListFriendsQueryDto
  ) {
    return this.friendService.listFriends(userId, query);
  }

  @Get('users/search')
  @ResponseMessage('搜索用户成功')
  public async searchUsers(
    @CurrentUser('userId') userId: EntityId,
    @Query() query: SearchFriendUsersQueryDto
  ) {
    return this.friendService.searchUsers(userId, query);
  }

  @Get('relations/:userId')
  @ResponseMessage('获取好友关系成功')
  public async getRelation(
    @CurrentUser('userId') viewerId: EntityId,
    @Param('userId', new SnowflakeIdPipe('用户 ID')) targetUserId: EntityId
  ) {
    return this.friendService.getRelation(viewerId, targetUserId);
  }

  @Get('requests')
  @ResponseMessage('获取好友申请列表成功')
  public async listRequests(
    @CurrentUser('userId') userId: EntityId,
    @Query() query: ListFriendRequestsQueryDto
  ) {
    return this.friendService.listRequests(userId, query);
  }

  @Post('requests')
  @RateLimit({
    prefix: 'friend:req',
    max: 20,
    windowSeconds: 60,
    dimension: 'user'
  })
  @ResponseMessage('好友申请已发送')
  public async sendRequest(
    @CurrentUser() user: AuthUserClaims,
    @Body() dto: CreateFriendRequestDto
  ) {
    return this.friendService.sendRequest(user, dto);
  }

  @Post('requests/:id/accept')
  @ResponseMessage('已同意好友申请')
  public async acceptRequest(
    @CurrentUser() user: AuthUserClaims,
    @Param('id', new SnowflakeIdPipe('申请 ID')) id: EntityId
  ) {
    return this.friendService.acceptRequest(user, id);
  }

  @Post('requests/:id/reject')
  @ResponseMessage('已拒绝好友申请')
  public async rejectRequest(
    @CurrentUser() user: AuthUserClaims,
    @Param('id', new SnowflakeIdPipe('申请 ID')) id: EntityId
  ) {
    return this.friendService.rejectRequest(user, id);
  }

  @Delete('requests/:id')
  @ResponseMessage('已撤回好友申请')
  public async cancelRequest(
    @CurrentUser() user: AuthUserClaims,
    @Param('id', new SnowflakeIdPipe('申请 ID')) id: EntityId
  ) {
    return this.friendService.cancelRequest(user, id);
  }

  @Patch(':friendUserId/remark')
  @ResponseMessage('备注修改成功')
  public async updateRemark(
    @CurrentUser('userId') userId: EntityId,
    @Param('friendUserId', new SnowflakeIdPipe('好友 ID')) friendUserId: EntityId,
    @Body() dto: UpdateFriendRemarkDto
  ) {
    return this.friendService.updateRemark(userId, friendUserId, dto.remark);
  }

  @Delete(':friendUserId')
  @ResponseMessage('已解除好友关系')
  public async removeFriend(
    @CurrentUser('userId') userId: EntityId,
    @Param('friendUserId', new SnowflakeIdPipe('好友 ID')) friendUserId: EntityId
  ) {
    return this.friendService.removeFriend(userId, friendUserId);
  }
}

@Module({
  controllers: [FriendController],
  providers: [FriendService],
  exports: [FriendService]
})
export class FriendModule {}
