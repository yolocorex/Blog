/**
 * @fileoverview Redis v5 高可用客户端服务（ADR-008）
 * @description
 *   关键高并发与可靠性特性：
 *   1. 结构化配置连接（杜绝 URL 字符串拼接引发的特殊字符密码解析故障与空密码 AUTH 报错）；
 *   2. 指数退避自动重连（上限 5s，瞬断自愈）；
 *   3. 内置 Lua 原子固定窗口限流脚本（单次网络 RTT 完成 `INCR + EXPIRE + TTL`，杜绝两步非原子死锁 Key）；
 *   4. 按需 Pub/Sub 连接管理与 NestJS `OnApplicationShutdown` 优雅退出。
 */
import { Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { createClient, type RedisClientOptions, type RedisClientType } from 'redis';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import type { DependencyHealthStatus } from '../../common/types';
import { withTimeout } from '../../common/utils/with-timeout.util';
import { getRedisConfig, type RedisConnectionConfig } from '../../config/env.validation';

/**
 * Redis Lua 原子限流脚本：
 * KEYS[1] = 限流键，ARGV[1] = 窗口秒数
 * 返回 { currentCount, ttlSeconds }
 */
const ATOMIC_RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

/**
 * 根据结构化配置构造 `redis@5` 客户端选项（纯函数导出便于单测断言）
 */
export function buildRedisClientOptions(cfg: RedisConnectionConfig): RedisClientOptions {
  const socketOpts = cfg.tls
    ? {
        host: cfg.host,
        port: cfg.port,
        tls: true as const,
        connectTimeout: 10000,
        keepAlive: true,
        keepAliveInitialDelay: 5000,
        reconnectStrategy: (retries: number) => Math.min(retries * 200, 5000)
      }
    : {
        host: cfg.host,
        port: cfg.port,
        connectTimeout: 10000,
        keepAlive: true,
        keepAliveInitialDelay: 5000,
        reconnectStrategy: (retries: number) => Math.min(retries * 200, 5000)
      };

  return {
    socket: socketOpts,
    ...(cfg.username ? { username: cfg.username } : {}),
    ...(cfg.password ? { password: cfg.password } : {}),
    database: cfg.database,
    name: cfg.name
  };
}

@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  public readonly client: RedisClientType;
  public pubClient: RedisClientType | null = null;
  public subClient: RedisClientType | null = null;
  private readonly cfg: RedisConnectionConfig;

  constructor(private readonly logger: AppLoggerService) {
    this.cfg = getRedisConfig();
    const options = buildRedisClientOptions(this.cfg);
    this.client = createClient(options) as RedisClientType;
    this.bindLifecycleLogs(this.client, 'main');
  }

  private bindLifecycleLogs(client: RedisClientType, role: string): void {
    client.on('connect', () => this.logger.info({ role }, 'redis_connecting'));
    client.on('ready', () => this.logger.info({ role }, 'redis_ready'));
    client.on('reconnecting', () => this.logger.warn({ role }, 'redis_reconnecting'));
    client.on('end', () => this.logger.warn({ role }, 'redis_connection_closed'));
    client.on('error', (err: Error) =>
      this.logger.error({ role, err: err?.message }, 'redis_client_error')
    );
  }

  /**
   * 模块启动期建立主连接与按需 Pub/Sub 通道（测试环境若未显式启动连接则保持惰性以支持内存 Mock）
   */
  public async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test' && process.env.SKIP_EXTERNAL_CONNECTIONS === 'true') {
      return;
    }
    if (!this.client.isOpen) {
      await this.client.connect();
    }

    if (this.cfg.enablePubSub && !this.pubClient) {
      const options = buildRedisClientOptions(this.cfg);
      this.pubClient = createClient(options) as RedisClientType;
      this.subClient = this.pubClient.duplicate() as RedisClientType;
      this.bindLifecycleLogs(this.pubClient, 'pub');
      this.bindLifecycleLogs(this.subClient, 'sub');
      await this.pubClient.connect();
      await this.subClient.connect();
    }
  }

  /**
   * 执行单 RTT Lua 原子固定窗口计数（自动兼容单元测试中替换了 `client.incr/expire` 的轻量 Mock）
   *
   * @param key 完整限流 Redis Key
   * @param windowSeconds 统计窗口秒数
   * @returns 当前窗口累计请求次数与剩余过期秒数
   */
  public async atomicFixedWindowIncr(
    key: string,
    windowSeconds: number
  ): Promise<{ current: number; ttl: number }> {
    if (typeof this.client.eval === 'function' && this.client.isOpen) {
      const raw = (await this.client.eval(ATOMIC_RATE_LIMIT_LUA, {
        keys: [key],
        arguments: [String(windowSeconds)]
      })) as [number, number];
      return {
        current: Number(raw[0] || 1),
        ttl: Number(raw[1] > 0 ? raw[1] : windowSeconds)
      };
    }

    // 兼容单测内存 Mock（无真实 Lua 引擎时降级为 incr + expire）
    const current = await this.client.incr(key);
    if (current === 1) {
      await this.client.expire(key, windowSeconds);
    }
    const ttl = typeof this.client.ttl === 'function' ? await this.client.ttl(key) : windowSeconds;
    return { current, ttl: ttl > 0 ? ttl : windowSeconds };
  }

  /**
   * Redis 健康探针（`PING` + 硬超时保护 + 毫秒级耗时统计）
   */
  public async checkHealth(timeoutMs = 2500): Promise<DependencyHealthStatus> {
    const startedAt = Date.now();
    try {
      const pong = await withTimeout(this.client.ping(), timeoutMs);
      return {
        status: pong === 'PONG' ? 'UP' : 'DOWN',
        latencyMs: Date.now() - startedAt
      };
    } catch {
      return {
        status: 'DOWN',
        latencyMs: Date.now() - startedAt
      };
    }
  }

  /**
   * 收到停机信号时按 sub -> pub -> main 顺序安全排空并关闭连接
   */
  public async onApplicationShutdown(): Promise<void> {
    const openClients = [this.subClient, this.pubClient, this.client].filter(
      (c): c is RedisClientType => Boolean(c && c.isOpen)
    );
    await Promise.allSettled(openClients.map((c) => c.quit()));
  }
}
