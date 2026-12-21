/*
 * @Description: 操作审计日志数据服务（非阻塞写入、多维条件分页检索、详情查看与按天归档清理）
 */
const { Op } = require('sequelize');
const { operationLog: OperationLog } = require('../model/index');
const { parsePagination } = require('../common/pagination');

class OperationLogService {
  /**
   * 写入单条操作审计日志
   *
   * @param {object} payload 审计日志数据对象
   * @returns {Promise<object>} 已创建的日志记录
   */
  async recordOperationLog(payload) {
    return OperationLog.create(payload);
  }

  /**
   * 多维条件分页检索操作审计日志（按创建时间倒序、雪花 ID 倒序）
   *
   * @param {object} query 查询条件
   * @returns {Promise<{ list: object[], total: number, pageNum: number, pageSize: number }>}
   */
  async findOperationLogs(query) {
    const {
      pageNum,
      pageSize,
      module,
      action,
      status,
      operatorId,
      requestId,
      keyword,
      startDate,
      endDate
    } = query;

    const {
      limit,
      offset,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({
      pageNum,
      pageSize
    });

    const where = {};

    if (module) where.module = module;
    if (action) where.action = action;
    if (status !== undefined && status !== '' && status !== null) {
      where.status = Number(status);
    }
    if (operatorId) where.operatorId = String(operatorId);
    if (requestId) where.requestId = requestId;

    if (keyword) {
      where[Op.or] = [
        { operatorName: { [Op.like]: `%${keyword}%` } },
        { description: { [Op.like]: `%${keyword}%` } },
        { requestPath: { [Op.like]: `%${keyword}%` } },
        { targetId: { [Op.like]: `%${keyword}%` } }
      ];
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt[Op.gte] =
          startDate.length === 10 ? new Date(`${startDate} 00:00:00`) : new Date(startDate);
      }
      if (endDate) {
        where.createdAt[Op.lte] =
          endDate.length === 10 ? new Date(`${endDate} 23:59:59`) : new Date(endDate);
      }
    }

    const { count, rows } = await OperationLog.findAndCountAll({
      where,
      limit,
      offset,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ]
    });

    return {
      list: rows.map((item) => item.get({ plain: true })),
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 按雪花 ID 查询单条操作日志详情
   *
   * @param {string} id 日志雪花 ID
   * @returns {Promise<object|null>}
   */
  async findOperationLogById(id) {
    const record = await OperationLog.findByPk(String(id));
    return record ? record.get({ plain: true }) : null;
  }

  /**
   * 按保留天数清理早于指定日期的历史操作日志
   *
   * @param {number} beforeDays 保留最近天数（至少 30 天）
   * @returns {Promise<number>} 清理的记录行数
   */
  async pruneOperationLogs(beforeDays) {
    const cutoff = new Date(Date.now() - Number(beforeDays) * 24 * 60 * 60 * 1000);
    return OperationLog.destroy({
      where: {
        createdAt: {
          [Op.lt]: cutoff
        }
      }
    });
  }
}

module.exports = new OperationLogService();
