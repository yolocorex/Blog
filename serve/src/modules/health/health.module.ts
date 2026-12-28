/**
 * @fileoverview 系统存活（/health）与就绪（/ready）运维健康检查模块
 * @description
 *   - `GET /health`：挂载于根路径，零外部 I/O，仅探测 Node.js 事件循环存活（ADR-008）；
 *   - `GET /ready`：挂载于根路径，`Promise.all` 并行带硬超时探测 PostgreSQL 与 Redis，
 *     任一依赖未就绪时抛出 HTTP `503`（`code: '50300'`）。
 */
import { Controller, Get, HttpException, HttpStatus, Module } from '@nestjs/common';
import { Public, ResponseMessage, SkipEnvelope } from '../../common/decorators';
import { getCurrentRequestId } from '../../common/logger/app-logger.service';
import { RedisService } from '../../database/redis/redis.service';
import { TransactionService } from '../../database/transaction.service';

@Controller()
export class HealthController {
  constructor(
    private readonly transactionService: TransactionService,
    private readonly redisService: RedisService
  ) {}

  /**
   * Liveness 存活探针（严禁访问数据库或缓存，确保高并发压力下探针不误杀容器）
   */
  @Public()
  @Get('health')
  @ResponseMessage('service is alive')
  public checkLiveness(): { status: 'UP'; uptimeSeconds: number } {
    return {
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime())
    };
  }

  /**
   * Readiness 就绪探针（并行带硬超时探测 PostgreSQL + Redis）
   */
  @Public()
  @Get('ready')
  @SkipEnvelope()
  public async checkReadiness(): Promise<Record<string, unknown>> {
    const timeoutMs = Number(process.env.READY_CHECK_TIMEOUT_MS) || 2500;
    const [postgres, redis] = await Promise.all([
      this.transactionService.checkHealth(timeoutMs),
      this.redisService.checkHealth(timeoutMs)
    ]);

    const checks = { postgres, redis };
    const allUp = postgres.status === 'UP' && redis.status === 'UP';
    const requestId = getCurrentRequestId();

    if (allUp) {
      return {
        code: '200',
        data: { status: 'READY', checks },
        message: 'service is ready',
        requestId,
        timestamp: Date.now()
      };
    }

    throw new HttpException(
      {
        status: 'NOT_READY',
        checks
      },
      HttpStatus.SERVICE_UNAVAILABLE
    );
  }
}

@Module({
  controllers: [HealthController]
})
export class HealthModule {}
