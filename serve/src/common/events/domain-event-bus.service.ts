/**
 * @fileoverview 进程内强类型领域事件总线（Post-Commit Domain Event Bus）
 * @description
 *   为什么引入领域事件总线：
 *   1. 低耦合：消除 `Auth`/`Article`/`Comment`/`Favorite`/`Follow`/`Announcement` 与 `Notification`/`WebSocket`
 *      之间的双向网状依赖，全仓彻底告别 NestJS `forwardRef` 循环引用；
 *   2. 高并发短事务：所有事件严格在主数据库事务 `COMMIT` 之后通过 `setImmediate` 异步派发，
 *      通知写库与 WebSocket/Redis 广播绝不占用主写事务的行锁与数据库连接时长；
 *   3. Fail-Open 隔离：单个订阅者异常仅记录结构化告警，绝不反向污染已成功的主业务请求。
 */
import { Global, Injectable, Module } from '@nestjs/common';
import { AppLoggerService } from '../logger/app-logger.service';
import type { EntityId } from '../types';

/** 强类型领域事件载荷字典 */
export interface DomainEventMap {
  /** 用户会话被单点互踢、锁定或删除，需实时断开其指定或全部 WebSocket 连接 */
  'auth.session.disconnect': {
    readonly userId: EntityId;
    readonly sessionId?: string | null;
    readonly reason:
      | 'userKicked'
      | 'userLogout'
      | 'tokenReplay'
      | 'userDeleted'
      | 'accountLocked'
      | 'userBanned'
      | 'passwordReset'
      | 'passwordChanged'
      | 'sessionRevoked';
  };
  /** 需要通过 Redis Pub/Sub 或本机 WS 网关向指定在线用户推送实时 JSON 消息 */
  'realtime.user.push': {
    readonly toUserIds: EntityId[];
    readonly payload: Record<string, unknown>;
  };
  /** 需要向正在浏览指定文章详情页的所有 WS 连接广播实时评论动态 */
  'realtime.article.broadcast': {
    readonly articleId: EntityId;
    readonly payload: Record<string, unknown>;
  };
  /** 需要向全站所有在线 WS 客户端广播重要事件（如系统公告上线/全站主题更新） */
  'realtime.global.broadcast': {
    readonly payload: Record<string, unknown>;
  };
  /** 业务互动产生站内信通知（收藏文章、关注用户、评论/回复/@提及、点赞评论、系统公告） */
  'notification.dispatch': {
    readonly fromUserId: EntityId | null;
    readonly toUserId: EntityId;
    readonly articleId?: EntityId | null;
    readonly commentId?: EntityId | null;
    readonly type: number;
    readonly title: string;
    readonly content?: string | null;
    readonly targetType: number;
    readonly targetId: EntityId;
    readonly extra?: Record<string, unknown> | null;
  };
}

export type DomainEventName = keyof DomainEventMap;
export type DomainEventHandler<K extends DomainEventName> = (
  payload: DomainEventMap[K]
) => Promise<void> | void;

@Injectable()
export class DomainEventBus {
  private readonly listeners = new Map<
    DomainEventName,
    Set<(payload: unknown) => Promise<void> | void>
  >();

  constructor(private readonly logger: AppLoggerService) {}

  /**
   * 订阅指定类型的领域事件
   *
   * @param eventName 领域事件名称
   * @param handler 异步或同步事件处理器
   * @returns 取消订阅清理函数
   */
  public on<K extends DomainEventName>(eventName: K, handler: DomainEventHandler<K>): () => void {
    let set = this.listeners.get(eventName);
    if (!set) {
      set = new Set();
      this.listeners.set(eventName, set);
    }
    const wrapped = handler as (payload: unknown) => Promise<void> | void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  /**
   * 异步非阻塞发布领域事件（必须在主业务事务 Commit 之后调用）
   *
   * @param eventName 领域事件名称
   * @param payload 强类型事件载荷
   */
  public emitAsync<K extends DomainEventName>(eventName: K, payload: DomainEventMap[K]): void {
    const handlers = this.listeners.get(eventName);
    if (!handlers || handlers.size === 0) return;

    const snapshot = Array.from(handlers);
    setImmediate(() => {
      for (const handler of snapshot) {
        Promise.resolve()
          .then(() => handler(payload))
          .catch((err: unknown) => {
            this.logger.warn(
              {
                eventName,
                err: err instanceof Error ? err.message : String(err)
              },
              'domain_event_handler_failed'
            );
          });
      }
    });
  }

  /**
   * 等待所有订阅处理器完成（用于需要即时投递确认的下线踢出等安全动作）
   */
  public async emitAndWait<K extends DomainEventName>(
    eventName: K,
    payload: DomainEventMap[K]
  ): Promise<void> {
    const handlers = this.listeners.get(eventName);
    if (!handlers || handlers.size === 0) return;

    await Promise.allSettled(
      Array.from(handlers).map(async (handler) => {
        try {
          await handler(payload);
        } catch (err: unknown) {
          this.logger.warn(
            {
              eventName,
              err: err instanceof Error ? err.message : String(err)
            },
            'domain_event_sync_handler_failed'
          );
        }
      })
    );
  }
}

@Global()
@Module({
  providers: [DomainEventBus],
  exports: [DomainEventBus]
})
export class DomainEventsModule {}
