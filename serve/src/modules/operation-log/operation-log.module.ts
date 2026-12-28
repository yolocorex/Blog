/**
 * @fileoverview 超级管理员操作审计日志检索与安全归档清理模块（OperationLogModule，ADR-005）
 * @description
 *   - 向全局 `OperationLogInterceptor` 提供 `AUDIT_LOG_WRITER_TOKEN` 异步持久化实现；
 *   - 归档清理接口强制要求 `beforeDays >= 30` 最短保留期，且清理操作本身强制写入审计日志。
 */
import { Body, Controller, Delete, Get, Injectable, Module, Param, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';
import { Brackets, LessThan, type Repository } from 'typeorm';
import { AuditLog, MinRoleLevel, ResponseMessage } from '../../common/decorators';
import { IsOptionalFilterId, PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import type { OperationLogWriteEntry } from '../../common/interceptors/operation-log.interceptor';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import { isValidEntityId } from '../../common/snowflake/id-generator';
import type { EntityId, PaginatedResult } from '../../common/types';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { OperationLogEntity } from '../../database/entities';

const DATE_TEXT_REGEX = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;

export class GetOperationLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  module?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  action?: string;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt({ message: 'status 必须为整数' })
  @IsIn([0, 1], { message: 'status 只能为 0 或 1' })
  status?: number;

  @IsOptional()
  @IsOptionalFilterId()
  operatorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  requestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  @Matches(DATE_TEXT_REGEX, { message: '时间格式必须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss' })
  startDate?: string;

  @IsOptional()
  @Matches(DATE_TEXT_REGEX, { message: '时间格式必须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm:ss' })
  endDate?: string;
}

export class PruneOperationLogsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'beforeDays 必须为整数' })
  @Min(30, { message: '审计日志最少保留 30 天' })
  @Max(3650, { message: 'beforeDays 不能超过 3650 天' })
  beforeDays?: number;
}

@Injectable()
export class OperationLogService {
  constructor(
    @InjectRepository(OperationLogEntity)
    private readonly opLogRepo: Repository<OperationLogEntity>
  ) {}

  /** 异步写入单条操作审计日志记录 */
  public async recordOperationLog(payload: OperationLogWriteEntry): Promise<OperationLogEntity> {
    const entity = this.opLogRepo.create({
      requestId: payload.requestId,
      operatorId: payload.operatorId,
      operatorName: payload.operatorName,
      operatorRole: payload.operatorRole,
      module: payload.module,
      action: payload.action,
      description: payload.description,
      targetType: payload.targetType,
      targetId: payload.targetId,
      httpMethod: payload.httpMethod,
      requestPath: payload.requestPath,
      requestParams: payload.requestParams,
      status: payload.status,
      errorCode: payload.errorCode,
      errorMessage: payload.errorMessage,
      ip: payload.ip,
      userAgent: payload.userAgent,
      durationMs: payload.durationMs
    });
    return this.opLogRepo.save(entity);
  }

  /** 多维条件分页检索操作审计日志（使用 PostgreSQL `ILIKE` 模糊检索） */
  public async findOperationLogs(
    query: GetOperationLogsQueryDto
  ): Promise<PaginatedResult<OperationLogEntity>> {
    const { limit, offset, pageNum, pageSize } = parsePagination({
      pageNum: query.pageNum,
      pageSize: query.pageSize
    });

    const qb = this.opLogRepo.createQueryBuilder('log');

    if (query.module && query.module.trim()) {
      qb.andWhere('log.module = :module', { module: query.module.trim() });
    }
    if (query.action && query.action.trim()) {
      qb.andWhere('log.action = :action', { action: query.action.trim() });
    }
    if (query.status !== undefined) {
      qb.andWhere('log.status = :status', { status: Number(query.status) });
    }
    if (query.operatorId && query.operatorId.trim() && query.operatorId.trim() !== '0') {
      if (!isValidEntityId(query.operatorId.trim())) {
        throw AppError.badRequest('operatorId 必须是合法的雪花 ID');
      }
      qb.andWhere('log.operator_id = :operatorId', { operatorId: query.operatorId.trim() });
    }
    if (query.requestId && query.requestId.trim()) {
      qb.andWhere('log.request_id = :requestId', { requestId: query.requestId.trim() });
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = buildContainsLikePattern(query.keyword);
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('log.operator_name ILIKE :kw', { kw })
            .orWhere('log.description ILIKE :kw', { kw })
            .orWhere('log.request_path ILIKE :kw', { kw })
            .orWhere('log.target_id ILIKE :kw', { kw });
        })
      );
    }
    if (query.startDate && query.startDate.trim()) {
      const s = query.startDate.trim();
      const startDt = s.length === 10 ? new Date(`${s}T00:00:00.000+08:00`) : new Date(s);
      if (Number.isNaN(startDt.getTime())) {
        throw AppError.badRequest('startDate 时间范围参数不合法');
      }
      qb.andWhere('log.created_at >= :startDt', { startDt });
    }
    if (query.endDate && query.endDate.trim()) {
      const e = query.endDate.trim();
      const endDt = e.length === 10 ? new Date(`${e}T23:59:59.999+08:00`) : new Date(e);
      if (Number.isNaN(endDt.getTime())) {
        throw AppError.badRequest('endDate 时间范围参数不合法');
      }
      qb.andWhere('log.created_at <= :endDt', { endDt });
    }

    qb.orderBy('log.createdAt', 'DESC').addOrderBy('log.id', 'DESC').skip(offset).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      list: rows.map((item) => Object.assign(item, { id: String(item.id) })),
      total,
      pageNum,
      pageSize
    };
  }

  /** 按雪花 ID 查询单条审计日志详情 */
  public async findOperationLogById(id: EntityId): Promise<OperationLogEntity | null> {
    const record = await this.opLogRepo.findOne({ where: { id: String(id) } });
    return record ? Object.assign(record, { id: String(record.id) }) : null;
  }

  /** 按保留天数清理早于截止时间的历史操作日志 */
  public async pruneOperationLogs(beforeDays: number): Promise<number> {
    const cutoff = new Date(Date.now() - Number(beforeDays) * 24 * 60 * 60 * 1000);
    const res = await this.opLogRepo.delete({ createdAt: LessThan(cutoff) });
    return res.affected ?? 0;
  }
}

@Controller('admin/operation-logs')
@MinRoleLevel(1)
export class OperationLogController {
  constructor(private readonly opLogService: OperationLogService) {}

  @Get()
  @ResponseMessage('获取操作日志列表成功')
  public async findAll(@Query() query: GetOperationLogsQueryDto) {
    return this.opLogService.findOperationLogs(query);
  }

  @Delete('prune')
  @AuditLog({
    module: 'audit',
    action: 'prune',
    description: '清理历史操作审计日志',
    targetType: 'operation_log'
  })
  @ResponseMessage('历史操作日志清理成功')
  public async prune(
    @Body() bodyDto: PruneOperationLogsDto,
    @Query() queryDto: PruneOperationLogsDto
  ) {
    const resolvedDays = bodyDto?.beforeDays ?? queryDto?.beforeDays;
    if (resolvedDays === undefined || resolvedDays === null) {
      throw AppError.badRequest('beforeDays 为必传整数参数（30 ~ 3650）');
    }
    const deletedCount = await this.opLogService.pruneOperationLogs(resolvedDays);
    return { deletedCount, beforeDays: Number(resolvedDays) };
  }

  @Get(':id')
  @ResponseMessage('获取操作日志详情成功')
  public async findById(@Param('id', new SnowflakeIdPipe('资源 ID')) id: EntityId) {
    const record = await this.opLogService.findOperationLogById(id);
    if (!record) {
      throw AppError.notFound('操作日志不存在');
    }
    return record;
  }
}

@Module({
  controllers: [OperationLogController],
  providers: [OperationLogService],
  exports: [OperationLogService]
})
export class OperationLogModule {}
