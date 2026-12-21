/*
 * @Description: 后台操作审计日志 API 类型定义（全链路 64-bit 雪花 ID 统一 string）
 */

import type { EntityId } from '@/types/app/common';

/** 审计业务模块枚举 */
export type OperationLogModule =
  | 'auth'
  | 'user'
  | 'article'
  | 'category'
  | 'tag'
  | 'route'
  | 'upload'
  | 'audit';

/** 操作执行状态：1 成功 / 0 失败 */
export type OperationLogStatus = 0 | 1;

/** 单条操作审计日志数据模型 */
export interface OperationLogItem {
  id: EntityId;
  requestId: string;
  operatorId: EntityId | null;
  operatorName: string;
  operatorRole: number | null;
  module: OperationLogModule | string;
  action: string;
  description: string;
  targetType: string | null;
  targetId: string | null;
  httpMethod: string;
  requestPath: string;
  requestParams: Record<string, unknown> | null;
  status: OperationLogStatus;
  errorCode: string | null;
  errorMessage: string | null;
  ip: string;
  userAgent: string;
  durationMs: number;
  createdAt: string;
}

/** 多维分页查询操作审计日志 */
export interface GetOperationLogs {
  Request: {
    pageNum?: number;
    pageSize?: number;
    module?: string;
    action?: string;
    status?: OperationLogStatus;
    operatorId?: EntityId;
    requestId?: string;
    keyword?: string;
    startDate?: string;
    endDate?: string;
  };
  Response: {
    list: OperationLogItem[];
    total: number;
    pageNum: number;
    pageSize: number;
  };
}

/** 查询单条操作审计日志详情 */
export interface GetOperationLogDetail {
  Response: OperationLogItem;
}

/** 按保留天数清理历史操作日志 */
export interface PruneOperationLogs {
  Request: {
    beforeDays: number;
  };
  Response: {
    deletedCount: number;
    beforeDays: number;
  };
}
