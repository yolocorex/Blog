/*
 * @Description: 超级管理员操作审计日志查询、详情与历史归档清理控制器
 */
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');
const {
  findOperationLogs,
  findOperationLogById,
  pruneOperationLogs
} = require('../service/operationLog.service');

class OperationLogController {
  /**
   * 多维分页检索操作审计日志（GET /api/v1/admin/operation-logs）
   */
  async findAll(ctx) {
    const res = await findOperationLogs(ctx.query);
    ctx.ok(res, '获取操作日志列表成功');
  }

  /**
   * 获取单条操作审计日志详情（GET /api/v1/admin/operation-logs/:id）
   */
  async findById(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) {
      throw AppError.badRequest('资源 ID 格式不合法');
    }

    const record = await findOperationLogById(String(id));
    if (!record) {
      throw AppError.notFound('操作日志不存在');
    }

    ctx.ok(record, '获取操作日志详情成功');
  }

  /**
   * 按保留天数清理历史操作日志（DELETE /api/v1/admin/operation-logs/prune）
   */
  async prune(ctx) {
    const { beforeDays } = ctx.request.body;
    const deletedCount = await pruneOperationLogs(Number(beforeDays));
    ctx.ok({ deletedCount, beforeDays: Number(beforeDays) }, '历史操作日志清理成功');
  }
}

module.exports = new OperationLogController();
