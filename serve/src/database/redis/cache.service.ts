/**
 * @fileoverview 企业级高并发热点缓存治理服务（CacheService）
 * @description
 *   针对高并发读多写少场景（动态路由树、RBAC 角色权限码、数据字典、有效系统公告、全站配置、未读通知汇总）
 *   内置三大生产级缓存防护机制：
 *   1. **Single-Flight（进程内并发回源合并）**：热点 Key 过期瞬间若涌入 1000 个并发请求，仅发起 1 次 PostgreSQL 查询，
 *      其余 999 个请求复用同一个 In-Flight Promise，根治**缓存击穿（Cache Stampede）**；
 *   2. **随机 TTL 抖动（TTL Jitter）**：在基准过期时间上自动叠加 0~10% 随机偏移，防止大批 Key 同秒集体失效引发**缓存雪崩**；
 *   3. **空值短哨兵（Null Sentinel）**：对查询结果为空的数据可选写入短效占位符，防止恶意遍历雪花 ID 造成**缓存穿透**；
 *   4. **Fail-Open 高可用降级**：当 Redis 短暂网络抖动不可用时自动降级直连数据库回源，绝不阻塞核心读链路。
 */
import { Injectable } from '@nestjs/common';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import { RedisService } from './redis.service';

const NULL_SENTINEL = '__YOLO_CACHE_NULL__';

export interface CacheGetOrSetOptions {
  /** 最大随机抖动秒数（未指定时默认取 baseTtl 的 10%，封顶 30 秒） */
  readonly jitterSeconds?: number;
  /** 当回源返回 null 时是否写入短效空值哨兵（秒），默认 0 表示不缓存 null */
  readonly cacheNullTtlSeconds?: number;
}

@Injectable()
export class CacheService {
  /** 进程内正在回源中的 Promise 映射表（Single-Flight 并发合并核心结构） */
  private readonly inFlightLoaders = new Map<string, Promise<unknown>>();

  constructor(
    private readonly redisService: RedisService,
    private readonly logger: AppLoggerService
  ) {}

  /**
   * 读取缓存；未命中时通过 Single-Flight 并发合并回源加载并自动回填 Redis
   *
   * @param key Redis 缓存键
   * @param ttlSeconds 基准缓存有效期（秒）
   * @param loader 数据库回源异步函数
   * @param options 抖动与空值哨兵策略
   * @returns 业务数据对象
   */
  public async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    options: CacheGetOrSetOptions = {}
  ): Promise<T> {
    // 1. 尝试命中 Redis 缓存
    try {
      if (this.redisService.client.isOpen || process.env.NODE_ENV === 'test') {
        const cached = await this.redisService.client.get(key);
        if (cached === NULL_SENTINEL) {
          return null as T;
        }
        if (cached !== null && cached !== undefined) {
          return JSON.parse(cached) as T;
        }
      }
    } catch (err: unknown) {
      this.logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        'cache_read_degraded_to_db'
      );
    }

    // 2. Single-Flight：检查当前进程内是否已有针对同一 key 的在途回源请求
    const existingPromise = this.inFlightLoaders.get(key);
    if (existingPromise) {
      return existingPromise as Promise<T>;
    }

    // 3. 发起唯一回源查询并异步回填缓存
    const loadTask = (async (): Promise<T> => {
      try {
        const freshValue = await loader();
        await this.writeBackSafely(key, freshValue, ttlSeconds, options);
        return freshValue;
      } finally {
        this.inFlightLoaders.delete(key);
      }
    })();

    this.inFlightLoaders.set(key, loadTask);
    return loadTask;
  }

  /**
   * 精确删除单个或多个缓存键（在主业务写事务 Commit 后调用以保证缓存最终一致性）
   */
  public async del(...keys: string[]): Promise<void> {
    const validKeys = keys.filter(Boolean);
    if (validKeys.length === 0) return;
    try {
      if (this.redisService.client.isOpen || process.env.NODE_ENV === 'test') {
        await this.redisService.client.del(validKeys);
      }
    } catch (err: unknown) {
      this.logger.warn(
        { keys: validKeys, err: err instanceof Error ? err.message : String(err) },
        'cache_invalidate_failed'
      );
    }
  }

  /**
   * 使用非阻塞 `SCAN` 游标按前缀批量清理关联缓存（严禁在生产环境使用阻塞主线程的 `KEYS *` 命令！）
   *
   * @param prefix 缓存键前缀（如 `dict:items:` 或 `app:init:`）
   */
  public async delByPrefix(prefix: string): Promise<void> {
    if (!prefix || !this.redisService.client.isOpen) return;
    try {
      let cursor = '0';
      do {
        const reply = await this.redisService.client.scan(cursor, {
          MATCH: `${prefix}*`,
          COUNT: 100
        });
        cursor = String(reply.cursor);
        if (reply.keys.length > 0) {
          await this.redisService.client.del(reply.keys);
        }
      } while (cursor !== '0');
    } catch (err: unknown) {
      this.logger.warn(
        { prefix, err: err instanceof Error ? err.message : String(err) },
        'cache_scan_invalidate_failed'
      );
    }
  }

  private async writeBackSafely<T>(
    key: string,
    value: T,
    ttlSeconds: number,
    options: CacheGetOrSetOptions
  ): Promise<void> {
    try {
      if (!this.redisService.client.isOpen && process.env.NODE_ENV !== 'test') return;

      if (value === null || value === undefined) {
        if (options.cacheNullTtlSeconds && options.cacheNullTtlSeconds > 0) {
          await this.redisService.client.set(key, NULL_SENTINEL, {
            EX: options.cacheNullTtlSeconds
          });
        }
        return;
      }

      const maxJitter =
        options.jitterSeconds ?? Math.min(30, Math.max(1, Math.floor(ttlSeconds * 0.1)));
      const effectiveTtl = ttlSeconds + Math.floor(Math.random() * (maxJitter + 1));

      await this.redisService.client.set(key, JSON.stringify(value), { EX: effectiveTtl });
    } catch (err: unknown) {
      this.logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        'cache_write_failed'
      );
    }
  }
}
