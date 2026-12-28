/**
 * @fileoverview 企业级事务管理器与 PostgreSQL 健康探针服务（TransactionService）
 * @description
 *   遵循 ADR-003 与高并发短事务铁律：
 *   1. 所有跨表写操作与逻辑外键级联清理统一包裹在 `runInTransaction` 中，自动提交、异常自动回滚，杜绝裸 QueryRunner 连接泄漏；
 *   2. 严禁在 `work` 回调内部发起外部慢网络请求（如 GitHub 图床上传、SMTP 发信、WS 广播），将 PG 行锁持有时间压缩在毫秒级。
 */
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { DependencyHealthStatus } from '../common/types';
import { withTimeout } from '../common/utils/with-timeout.util';

@Injectable()
export class TransactionService {
  constructor(public readonly dataSource: DataSource) {}

  /**
   * 在托管 PostgreSQL 事务内执行原子工作单元，成功自动 COMMIT，抛错自动 ROLLBACK
   *
   * @param work 接收事务级 `EntityManager` 的异步业务逻辑
   * @returns `work` 的返回值
   */
  public async runInTransaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(async (manager) => work(manager));
  }

  /**
   * PostgreSQL 就绪探针（`SELECT 1` + 硬超时保护 + 毫秒级耗时统计）
   */
  public async checkHealth(timeoutMs = 2500): Promise<DependencyHealthStatus> {
    const startedAt = Date.now();
    try {
      await withTimeout(this.dataSource.query('SELECT 1'), timeoutMs);
      return {
        status: 'UP',
        latencyMs: Date.now() - startedAt
      };
    } catch {
      return {
        status: 'DOWN',
        latencyMs: Date.now() - startedAt
      };
    }
  }
}
