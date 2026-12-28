/**
 * @fileoverview 全局 PostgreSQL TypeORM 数据库模块（DatabaseModule）
 * @description
 *   核心生产加固配置：
 *   - `createForeignKeyConstraints: false`：全局禁止生成物理外键约束（ADR-003）；
 *   - `synchronize: false`（生产硬禁自动建表，统一走 `migrations/` SQL 迁移，ADR-009）；
 *   - 连接池注入 `statement_timeout` 与东八区 `TimeZone=Asia/Shanghai`，防止单条慢查询拖垮整个连接池；
 *   - 自定义 TypeORM Pino 慢查询告警记录器（超过 `PG_SLOW_QUERY_MS` 自动输出结构化 `pg_slow_query` 告警）。
 */
import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Logger as TypeOrmLogger } from 'typeorm';
import { AppLoggerService } from '../common/logger/app-logger.service';
import { getDbConfig } from '../config/env.validation';
import { ALL_ENTITIES } from './entities';
import { TransactionService } from './transaction.service';

class PinoTypeOrmLogger implements TypeOrmLogger {
  constructor(private readonly logger: AppLoggerService) {}

  public logQuery(query: string, parameters?: unknown[]): void {
    if (process.env.NODE_ENV === 'development' && process.env.LOG_SQL_DEBUG === 'true') {
      this.logger.debug({ query, paramsCount: parameters?.length ?? 0 }, 'pg_query');
    }
  }

  public logQueryError(error: string | Error, query: string): void {
    this.logger.error(
      { err: error instanceof Error ? error.message : error, query },
      'pg_query_error'
    );
  }

  public logQuerySlow(time: number, query: string): void {
    this.logger.warn({ timingMs: time, query }, 'pg_slow_query');
  }

  public logSchemaBuild(message: string): void {
    this.logger.info({ message }, 'pg_schema_build');
  }

  public logMigration(message: string): void {
    this.logger.info({ message }, 'pg_migration');
  }

  public log(level: 'log' | 'info' | 'warn', message: unknown): void {
    if (level === 'warn') this.logger.warn({ message: String(message) }, 'typeorm_warn');
  }
}

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppLoggerService],
      useFactory: (logger: AppLoggerService) => {
        const cfg = getDbConfig();
        return {
          type: 'postgres' as const,
          host: cfg.host,
          port: cfg.port,
          username: cfg.user,
          password: cfg.password,
          database: cfg.database,
          entities: ALL_ENTITIES,
          synchronize: cfg.autoSync,
          createForeignKeyConstraints: false,
          maxQueryExecutionTime: cfg.slowQueryMs,
          logger: new PinoTypeOrmLogger(logger),
          ssl: cfg.ssl ? { rejectUnauthorized: true } : false,
          extra: {
            max: cfg.poolMax,
            min: cfg.poolMin,
            idleTimeoutMillis: cfg.idleTimeoutMs,
            connectionTimeoutMillis: cfg.connectTimeoutMs,
            statement_timeout: cfg.statementTimeoutMs,
            options: '-c timezone=Asia/Shanghai'
          }
        };
      }
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES)
  ],
  providers: [TransactionService],
  exports: [TypeOrmModule, TransactionService]
})
export class DatabaseModule {}
