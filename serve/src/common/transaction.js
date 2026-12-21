/*
 * @Description: Sequelize 托管事务封装工具（自动 commit / rollback，根绝提前 return 导致的事务连接泄漏）
 */
const sequelize = require('../db/sequelize.js');

/**
 * 在数据库托管事务中执行业务逻辑：回调正常返回自动提交，抛出异常自动回滚
 *
 * @template T
 * @param {(transaction: import('sequelize').Transaction) => Promise<T>} task 事务内执行的异步任务
 * @returns {Promise<T>} 业务回调返回值
 */
async function withTransaction(task) {
  return sequelize.transaction(async (transaction) => {
    return task(transaction);
  });
}

module.exports = {
  withTransaction
};
