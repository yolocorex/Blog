/**
 * @fileoverview 企业级原生 WebSocket 实时通信网关与领域事件桥接服务（RealtimeModule）
 * @description
 *   100% 兼容前端原生 `new WebSocket('ws://.../...')` 协议，并实施高并发保护：
 *   - 连接鉴权：握手阶段核验 `?token=` AccessToken 及 Redis 会话有效/锁定/删除状态；
 *   - 资源限额：单用户最多允许 `5` 个并发连接（超出自动平滑淘汰最旧连接），单连接发送背压阈值 `1MB`；
 *   - 低耦合解耦：通过 `DomainEventBus` 监听会话踢出与实时推送事件，结合 Redis Pub/Sub 支持水平多实例扩展！
 */
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import {
  Global,
  Inject,
  Injectable,
  Module,
  Optional,
  type OnApplicationShutdown,
  type OnModuleInit
} from '@nestjs/common';
import jwt from 'jsonwebtoken';
import WebSocket, { WebSocketServer } from 'ws';
import { DomainEventBus } from '../common/events/domain-event-bus.service';
import { AppLoggerService } from '../common/logger/app-logger.service';
import { isValidEntityId } from '../common/snowflake/id-generator';
import type { AuthUserClaims, EntityId } from '../common/types';
import { RedisService } from '../database/redis/redis.service';

export const UNREAD_SUMMARY_LOADER_TOKEN = Symbol('UNREAD_SUMMARY_LOADER_TOKEN');
export type UnreadSummaryLoader = (userId: EntityId) => Promise<unknown>;

export interface AuthenticatedWebSocket extends WebSocket {
  user?: AuthUserClaims;
  userId?: EntityId;
  articleId?: EntityId | null;
  isAlive?: boolean;
}

/** 单用户最大并发 WS 连接数，防异常重连耗尽文件描述符 */
const MAX_CONNECTIONS_PER_USER = 5;
/** 单连接最大发送缓冲区背压阈值（1MB），防慢消费者阻塞 Node 事件循环 */
const MAX_BUFFERED_BYTES = 1024 * 1024;
/** 客户端上行单帧最大字节数（16KB，仅承载 PING/INIT_USER/WATCH_ARTICLE 控制信令，阻断超大帧内存 DoS） */
const MAX_INCOMING_PAYLOAD_BYTES = 16 * 1024;

const DISCONNECT_MESSAGES: Readonly<Record<string, string>> = {
  tokenInvalid: '登录状态失效，请重新登录',
  tokenReplay: '检测到登录凭据异常，已强制下线',
  userDeleted: '账号已被删除，无法继续使用',
  userKicked: '账号已在其他设备登录',
  userLogout: '用户已登出',
  passwordReset: '密码已重置，请重新登录',
  passwordChanged: '密码已修改，请重新登录',
  sessionRevoked: '登录会话已失效，请重新登录',
  accountLocked: '账号已被管理员锁定，强制下线',
  userBanned: '账号已被禁言'
};

@Injectable()
export class RealtimeGatewayService implements OnModuleInit, OnApplicationShutdown {
  /** 文章详情实时评论监听组：Map<articleId, Set<AuthenticatedWebSocket>> */
  private readonly articleClientsMap = new Map<EntityId, Set<AuthenticatedWebSocket>>();
  /** 在线用户连接池：Map<userId, Set<AuthenticatedWebSocket>> */
  private readonly userClientsMap = new Map<EntityId, Set<AuthenticatedWebSocket>>();

  private wssInstance: WebSocketServer | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private unreadLoader: UnreadSummaryLoader | null = null;

  constructor(
    private readonly redisService: RedisService,
    private readonly eventBus: DomainEventBus,
    private readonly logger: AppLoggerService,
    @Optional()
    @Inject(UNREAD_SUMMARY_LOADER_TOKEN)
    initialUnreadLoader?: UnreadSummaryLoader
  ) {
    if (initialUnreadLoader) {
      this.unreadLoader = initialUnreadLoader;
    }
  }

  /**
   * 供 NotificationModule 启动期动态注册未读数加载器，彻底消除模块间循环依赖
   */
  public registerUnreadSummaryLoader(loader: UnreadSummaryLoader): void {
    this.unreadLoader = loader;
  }

  public onModuleInit(): void {
    // 订阅领域事件总线：响应单点互踢/锁定/软删除下线事件
    this.eventBus.on('auth.session.disconnect', async ({ userId, sessionId, reason }) => {
      await this.disconnectUserSockets(userId, sessionId ?? null, reason);
    });

    // 订阅定点用户实时推送事件
    this.eventBus.on('realtime.user.push', async ({ toUserIds, payload }) => {
      await this.publishToUsers(toUserIds, payload);
    });

    // 订阅文章评论区实时广播事件
    this.eventBus.on('realtime.article.broadcast', async ({ articleId, payload }) => {
      await this.publishToArticle(articleId, payload);
    });

    // 订阅全站实时广播事件（系统公告上线等）
    this.eventBus.on('realtime.global.broadcast', async ({ payload }) => {
      await this.publishGlobal(payload);
    });
  }

  /**
   * 将原生 `ws` WebSocketServer 挂载至底层 HTTP Server，并订阅 Redis Pub/Sub 跨实例广播频道
   */
  public async attachToHttpServer(server: HttpServer): Promise<void> {
    if (this.wssInstance || process.env.ENABLE_COMMENT_MODULE === 'false') {
      return;
    }

    const wss = new WebSocketServer({
      server,
      maxPayload: MAX_INCOMING_PAYLOAD_BYTES
    });
    this.wssInstance = wss;

    wss.on('connection', (ws: AuthenticatedWebSocket, req: IncomingMessage) => {
      void this.handleNewConnection(ws, req);
    });

    wss.on('error', (err: Error) => {
      this.logger.error({ err: err?.message }, 'ws_server_error');
    });

    // 订阅 Redis Pub/Sub 跨实例同步频道（comment:* / notify:* / dm:* / announcement:broadcast）
    const subClient = this.redisService.subClient;
    if (subClient && subClient.isOpen) {
      await subClient.pSubscribe('comment:*', (message, channel) => {
        const articleId = channel.split(':')[1];
        if (articleId) this.deliverRawToArticleLocal(articleId, message);
      });

      await subClient.pSubscribe('notify:*', (message, channel) => {
        const userId = channel.split(':')[1];
        if (userId) this.deliverRawToUserLocal(userId, message);
      });

      await subClient.pSubscribe('dm:*', (message, channel) => {
        const userId = channel.split(':')[1];
        if (userId) this.deliverRawToUserLocal(userId, message);
      });

      await subClient.subscribe('announcement:broadcast', (message) => {
        this.deliverRawGlobalLocal(message);
      });
    }

    // 30 秒心跳探活，自动回收半开僵尸连接
    this.heartbeatTimer = setInterval(() => {
      wss.clients.forEach((rawClient) => {
        const client = rawClient as AuthenticatedWebSocket;
        if (!client.isAlive) {
          this.cleanupWebSocket(client);
          client.terminate();
          return;
        }
        client.isAlive = false;
        client.ping();
      });
    }, 30000);
    this.heartbeatTimer.unref?.();
  }

  /**
   * 向指定用户推送实时消息（若 Redis Pub/Sub 可用走集群广播，否则回退本机内存直推）
   */
  public async publishToUsers(
    userIds: readonly EntityId[],
    payload: Record<string, unknown>,
    channelPrefix: 'notify' | 'dm' = 'notify'
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds.map(String).filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const rawText = JSON.stringify(payload);
    const pub = this.redisService.pubClient;

    if (pub && pub.isOpen) {
      await Promise.allSettled(
        uniqueIds.map((uid) => pub.publish(`${channelPrefix}:${uid}`, rawText))
      );
      return;
    }

    for (const uid of uniqueIds) {
      this.deliverRawToUserLocal(uid, rawText);
    }
  }

  /**
   * 向指定文章详情页的所有观察者广播评论/点赞/置顶实时事件
   */
  public async publishToArticle(
    articleId: EntityId,
    payload: Record<string, unknown>
  ): Promise<void> {
    const aid = String(articleId);
    const rawText = JSON.stringify(payload);
    const pub = this.redisService.pubClient;

    if (pub && pub.isOpen) {
      await pub.publish(`comment:${aid}`, rawText);
      return;
    }

    this.deliverRawToArticleLocal(aid, rawText);
  }

  /**
   * 向全站所有在线客户端广播系统公告或外观更新事件
   */
  public async publishGlobal(payload: Record<string, unknown>): Promise<void> {
    const rawText = JSON.stringify(payload);
    const pub = this.redisService.pubClient;

    if (pub && pub.isOpen) {
      await pub.publish('announcement:broadcast', rawText);
      return;
    }

    this.deliverRawGlobalLocal(rawText);
  }

  /**
   * 强制断开指定用户的指定会话（或全端连接）并下发 `LOGOUT` 帧
   */
  public async disconnectUserSockets(
    userId: EntityId,
    sessionId: string | null = null,
    type = 'tokenInvalid'
  ): Promise<void> {
    const uid = String(userId);
    const message = DISCONNECT_MESSAGES[type] || DISCONNECT_MESSAGES.tokenInvalid;
    const clients = this.userClientsMap.get(uid);
    if (!clients || clients.size === 0) return;

    const disconnectAll =
      !sessionId ||
      type === 'userDeleted' ||
      type === 'passwordReset' ||
      type === 'passwordChanged' ||
      type === 'tokenReplay' ||
      type === 'accountLocked';

    for (const client of Array.from(clients)) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const clientSessionId = client.user?.sessionId;
      if (disconnectAll || clientSessionId === sessionId) {
        this.safeSend(client, { type: 'LOGOUT', message });
        client.close(4001, message);
        this.cleanupWebSocket(client);
      }
    }
  }

  /**
   * 获取当前实例实时 WebSocket 在线统计指标（供超管 Dashboard 监控看板读取）
   */
  public getOnlineStats(): { onlineUsers: number; onlineConnections: number } {
    let onlineConnections = 0;
    for (const clients of this.userClientsMap.values()) {
      onlineConnections += clients.size;
    }
    return {
      onlineUsers: this.userClientsMap.size,
      onlineConnections
    };
  }

  public async onApplicationShutdown(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.articleClientsMap.clear();
    this.userClientsMap.clear();

    if (!this.wssInstance) return;
    const wss = this.wssInstance;
    this.wssInstance = null;
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
  }

  private async handleNewConnection(
    ws: AuthenticatedWebSocket,
    req: IncomingMessage
  ): Promise<void> {
    const url = req.url || '';
    const queryString = url.split('?')[1] || '';
    const params = new URLSearchParams(queryString);
    const token = params.get('token');
    const secret = process.env.JWT_SECRET || '';

    if (!token) {
      ws.close(1008, 'Missing token');
      return;
    }

    try {
      const user = jwt.verify(token, secret) as AuthUserClaims;
      if (user.tokenType === 'refresh') {
        ws.close(1008, 'Invalid token type');
        return;
      }

      const uid = String(user.userId);
      const jti = String(user.jti || '');
      const [activeJti, deletedStatus, lockedStatus, blacklisted] =
        await this.redisService.client.mGet([
          `refresh_token:user:${uid}`,
          `user_status:${uid}`,
          `user_lock:${uid}`,
          `blacklist:${uid}:${jti}`
        ]);

      if (deletedStatus === 'deleted' || lockedStatus === 'locked') {
        ws.close(4001, lockedStatus === 'locked' ? '账号已被锁定，请联系管理员' : '账号已停用');
        return;
      }
      if (blacklisted === 'invalid' || !activeJti || activeJti !== jti) {
        ws.close(1008, '登录状态已失效，请重新登录');
        return;
      }

      ws.user = user;
      ws.userId = uid;

      let userSockets = this.userClientsMap.get(uid);
      if (!userSockets) {
        userSockets = new Set();
        this.userClientsMap.set(uid, userSockets);
      }

      while (userSockets.size >= MAX_CONNECTIONS_PER_USER) {
        const oldest = userSockets.values().next().value;
        if (!oldest) break;
        this.cleanupWebSocket(oldest);
        try {
          oldest.close(1008, '连接数超过上限，已释放较早连接');
        } catch {
          oldest.terminate();
        }
      }
      userSockets.add(ws);

      if (this.unreadLoader) {
        try {
          const summary = await this.unreadLoader(uid);
          this.safeSend(ws, { type: 'UNREAD_SUMMARY', summary });
        } catch (err: unknown) {
          this.logger.warn(
            { err: err instanceof Error ? err.message : String(err), userId: uid },
            'ws_initial_unread_failed'
          );
        }
      }
    } catch {
      ws.close(1008, '登录状态已失效，请重新登录');
      return;
    }

    ws.on('message', (rawMsg) => {
      void this.handleClientMessage(ws, String(rawMsg));
    });
    ws.on('close', () => this.cleanupWebSocket(ws));
    ws.on('error', (err: Error) => {
      this.cleanupWebSocket(ws);
      this.logger.error({ err: err?.message }, 'ws_client_error');
    });

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
  }

  private async handleClientMessage(ws: AuthenticatedWebSocket, rawText: string): Promise<void> {
    try {
      const data = JSON.parse(rawText) as { type?: string; articleId?: string };

      if (data.type === 'PING') {
        this.safeSend(ws, { type: 'PONG' });
        return;
      }

      if (data.type === 'INIT_USER' && ws.userId && this.unreadLoader) {
        const summary = await this.unreadLoader(ws.userId);
        this.safeSend(ws, { type: 'UNREAD_SUMMARY', summary });
        return;
      }

      if (data.type === 'WATCH_ARTICLE' && data.articleId && isValidEntityId(data.articleId)) {
        if (ws.articleId && this.articleClientsMap.has(ws.articleId)) {
          const prevSet = this.articleClientsMap.get(ws.articleId);
          prevSet?.delete(ws);
          if (prevSet && prevSet.size === 0) this.articleClientsMap.delete(ws.articleId);
        }
        const aid = String(data.articleId);
        let set = this.articleClientsMap.get(aid);
        if (!set) {
          set = new Set();
          this.articleClientsMap.set(aid, set);
        }
        set.add(ws);
        ws.articleId = aid;
        return;
      }

      if (data.type === 'UNWATCH_ARTICLE') {
        if (ws.articleId && this.articleClientsMap.has(ws.articleId)) {
          const set = this.articleClientsMap.get(ws.articleId);
          set?.delete(ws);
          if (set && set.size === 0) this.articleClientsMap.delete(ws.articleId);
        }
        ws.articleId = null;
      }
    } catch (err: unknown) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'ws_message_parse_failed'
      );
    }
  }

  private cleanupWebSocket(ws: AuthenticatedWebSocket): void {
    if (ws.articleId && this.articleClientsMap.has(ws.articleId)) {
      const set = this.articleClientsMap.get(ws.articleId);
      set?.delete(ws);
      if (set && set.size === 0) this.articleClientsMap.delete(ws.articleId);
    }
    if (ws.userId && this.userClientsMap.has(ws.userId)) {
      const set = this.userClientsMap.get(ws.userId);
      set?.delete(ws);
      if (set && set.size === 0) this.userClientsMap.delete(ws.userId);
    }
  }

  private safeSend(ws: AuthenticatedWebSocket, payload: Record<string, unknown>): void {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) {
      ws.send(JSON.stringify(payload));
    }
  }

  private safeSendRaw(ws: AuthenticatedWebSocket, rawText: string): void {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) {
      ws.send(rawText);
    }
  }

  private deliverRawToArticleLocal(articleId: EntityId, rawText: string): void {
    const clients = this.articleClientsMap.get(String(articleId));
    if (!clients) return;
    for (const client of clients) {
      this.safeSendRaw(client, rawText);
    }
  }

  private deliverRawToUserLocal(userId: EntityId, rawText: string): void {
    const clients = this.userClientsMap.get(String(userId));
    if (!clients) return;
    for (const client of clients) {
      this.safeSendRaw(client, rawText);
    }
  }

  private deliverRawGlobalLocal(rawText: string): void {
    if (!this.wssInstance) return;
    this.wssInstance.clients.forEach((client) => {
      this.safeSendRaw(client as AuthenticatedWebSocket, rawText);
    });
  }
}

@Global()
@Module({
  providers: [RealtimeGatewayService],
  exports: [RealtimeGatewayService]
})
export class RealtimeModule {}
