/*
 * @Description: 企业级 64-bit Snowflake 雪花分布式 ID 生成器（BIGINT UNSIGNED 主键、趋势递增防 InnoDB 页分裂、全链路字符串传输防 JS 精度丢失）
 */

/** 自定义纪元起点：2025-01-01T00:00:00.000Z（可稳定支撑约 69 年） */
const CUSTOM_EPOCH_MS = 1735689600000n;

/** 节点位宽（10 bit，支持 0 ~ 1023 共 1024 个集群实例） */
const WORKER_ID_BITS = 10n;
/** 毫秒内序列号位宽（12 bit，单节点单毫秒最多生成 4096 个 ID） */
const SEQUENCE_BITS = 12n;

const MAX_WORKER_ID = (1n << WORKER_ID_BITS) - 1n;
const MAX_SEQUENCE = (1n << SEQUENCE_BITS) - 1n;

const WORKER_ID_SHIFT = SEQUENCE_BITS;
const TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS;

/** 允许自旋等待的最大时钟回拨阈值（毫秒） */
const MAX_CLOCK_BACKWARD_MS = 5n;

/** 合法实体 ID 字符串正则（1~20 位正整数，兼容 18~19 位雪花 ID 并阻断注入与负值） */
const ENTITY_ID_REGEX = /^[1-9]\d{0,19}$/;

class SnowflakeGenerator {
  /**
   * 构造雪花 ID 生成器实例
   *
   * @param {number} [workerId=0] 集群工作节点编号（0 ~ 1023）
   */
  constructor(workerId = 0) {
    const parsed = Number.isInteger(workerId) ? workerId : 0;
    if (parsed < 0 || BigInt(parsed) > MAX_WORKER_ID) {
      throw new RangeError(`SNOWFLAKE_WORKER_ID 必须在 0 ~ ${MAX_WORKER_ID} 之间`);
    }
    this.workerId = BigInt(parsed);
    this.lastTimestamp = -1n;
    this.sequence = 0n;
  }

  /**
   * 阻塞等待至下一毫秒（仅在同毫秒序列号耗尽或轻微时钟回拨时触发）
   *
   * @param {bigint} targetTimestamp 目标毫秒时间戳
   * @returns {bigint} 推进后的当前毫秒时间戳
   */
  waitUntilNextMillis(targetTimestamp) {
    let now = BigInt(Date.now());
    while (now <= targetTimestamp) {
      now = BigInt(Date.now());
    }
    return now;
  }

  /**
   * 生成全局唯一、时间趋势递增的 64-bit 雪花 ID（返回十进制字符串避免 JS Number 53 位精度丢失）
   *
   * @returns {string} 无符号 64 位整数十进制字符串
   * @throws {Error} 检测到超过 5ms 的严重时钟回拨时抛出异常
   */
  nextId() {
    let timestamp = BigInt(Date.now());

    // 时钟回拨保护：<= 5ms 自旋追平，> 5ms 拒绝签发防 ID 碰撞
    if (timestamp < this.lastTimestamp) {
      const offset = this.lastTimestamp - timestamp;
      if (offset <= MAX_CLOCK_BACKWARD_MS) {
        timestamp = this.waitUntilNextMillis(this.lastTimestamp);
      } else {
        throw new Error(`检测到严重系统时钟回拨（${offset}ms），拒绝生成雪花 ID`);
      }
    }

    if (timestamp === this.lastTimestamp) {
      this.sequence = (this.sequence + 1n) & MAX_SEQUENCE;
      if (this.sequence === 0n) {
        timestamp = this.waitUntilNextMillis(this.lastTimestamp);
      }
    } else {
      this.sequence = 0n;
    }

    this.lastTimestamp = timestamp;

    const id =
      ((timestamp - CUSTOM_EPOCH_MS) << TIMESTAMP_SHIFT) |
      (this.workerId << WORKER_ID_SHIFT) |
      this.sequence;

    return id.toString();
  }
}

const configuredWorkerId = Number.parseInt(process.env.SNOWFLAKE_WORKER_ID || '1', 10);
const defaultGenerator = new SnowflakeGenerator(
  Number.isNaN(configuredWorkerId) ? 1 : configuredWorkerId
);

/**
 * 使用全局默认节点生成器签发一个雪花 ID 字符串
 *
 * @returns {string} 64-bit 雪花 ID 字符串
 */
function generateId() {
  return defaultGenerator.nextId();
}

/**
 * 校验输入是否为合法的无符号整数实体 ID（防负值、非法字符与 SQL 拼接）
 *
 * @param {unknown} value 待校验值
 * @returns {boolean} 合法返回 true
 */
function isValidEntityId(value) {
  return ENTITY_ID_REGEX.test(String(value ?? ''));
}

module.exports = {
  SnowflakeGenerator,
  ENTITY_ID_REGEX,
  generateId,
  isValidEntityId
};
