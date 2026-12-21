/*
 * @Description: 超级管理员操作审计日志 API 服务（检索分页、单条详情与按天归档清理）
 */

import { http } from '@/api/http';
import type { EntityId } from '@/types/app/common';
import type { GetOperationLogDetail, GetOperationLogs, PruneOperationLogs } from './types';

/**
 * 多维条件分页检索操作审计日志（GET /api/v1/admin/operation-logs）
 */
export const getOperationLogs = (params: GetOperationLogs['Request']) =>
  http.get<GetOperationLogs['Response'], GetOperationLogs['Request']>({
    url: '/admin/operation-logs',
    params
  });

/**
 * 查看单条操作审计日志完整详情（GET /api/v1/admin/operation-logs/:id）
 */
export const getOperationLogById = (id: EntityId) =>
  http.get<GetOperationLogDetail['Response']>({
    url: `/admin/operation-logs/${id}`
  });

/**
 * 按保留天数清理历史审计日志（DELETE /api/v1/admin/operation-logs/prune，强制保留 >= 30 天）
 */
export const pruneOperationLogs = (params: PruneOperationLogs['Request']) =>
  http.delete<PruneOperationLogs['Response'], PruneOperationLogs['Request']>({
    url: '/admin/operation-logs/prune',
    params,
    config: {
      ignoreLoading: false
    },
    customizeOpt: {
      useBodyForDelete: true
    }
  });
