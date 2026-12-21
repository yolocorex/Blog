/*
 * @Description: 异步任务硬超时保护工具（用于健康探针，防止 TCP 半开连接长时间挂死）
 */

/**
 * 为异步任务附加硬超时保护
 *
 * @template T
 * @param {Promise<T>} task 待执行任务
 * @param {number} timeoutMs 超时毫秒数
 * @returns {Promise<T>} 超时将以 Error 拒绝
 */
function withTimeout(task, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`health check timeout after ${timeoutMs}ms`)),
      timeoutMs
    );
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

module.exports = {
  withTimeout
};
