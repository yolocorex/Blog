/**
 * @fileoverview 企业级 64-bit Snowflake 雪花分布式 ID 生成器（ADR-002）
 * @description
 *   位宽分配（共 63 bit 有效正数位，完美契合 PostgreSQL 有符号 8 字节 BIGINT 上限 2^63 - 1）：
 *   - 符号位：1 bit（固定为 0，确保全正数）
 *   - 时间戳偏移：41 bit（自 2025-01-01T00:00:00Z 起可连续运行约 69.7 年）
 *   - 工作节点 ID：10 bit（支持 0 ~ 1023 共 1024 个无状态多实例节点）
 *   - 毫秒序列号：12 bit（单实例每毫秒最高并发签发 4096 个单调递增 ID）
 *
 *   为什么返回 string（EntityId）：
 *   JavaScript IEEE-754 双精度浮点数 Number.MAX_SAFE_INTEGER 仅为 2^53 - 1，
 *   64 位雪花 ID 若转 Number 会丢失低位精度导致严重串号 Bug，故全链路强制使用十进制字符串。
 */
import type { EntityId } from '../types';

/** 自定义纪元起点：2025-01-01T00:00:00.000Z */
const CUSTOM_EPOCH_MS = 1735689600000n;

const WORKER_ID_BITS = 10n;
const SEQUENCE_BITS = 12n;

const MAX_WORKER_ID = (1n << WORKER_ID_BITS) - 1n;
const MAX_SEQUENCE = (1n << SEQUENCE_BITS) - 1n;

const WORKER_ID_SHIFT = SEQUENCE_BITS;
const TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS;

/** 允许自旋追平的最大轻微 NTP 时钟回拨容忍窗口（毫秒） */
const MAX_CLOCK_BACKWARD_MS = 5n;

/** 合法实体 ID 正则（1~20 位正整数字符串，兼容种子短 ID 1~1000 与 18~19 位雪花 ID，阻断负值与注入） */
export const ENTITY_ID_REGEX = /^[1-9]\d{0,19}$/;

export class SnowflakeGenerator {
  private readonly workerId: bigint;
  private lastTimestamp = -1n;
  private sequence = 0n;

  /**
   * 构造独立雪花 ID 生成器实例
   *
   * @param workerId 集群节点编号（0 ~ 1023）
   * @throws {RangeError} workerId 超出 10-bit 允许范围时抛出
   */
  constructor(workerId = 0) {
    const parsed = Number.isInteger(workerId) ? workerId : 0;
    if (parsed < 0 || BigInt(parsed) > MAX_WORKER_ID) {
      throw new RangeError(`SNOWFLAKE_WORKER_ID 必须在 0 ~ ${MAX_WORKER_ID} 之间`);
    }
    this.workerId = BigInt(parsed);
  }

  /**
   * 自旋等待至目标毫秒之后（仅在同毫秒 4096 序列耗尽或 <= 5ms 极小 NTP 回拨时触发）
   */
  private waitUntilNextMillis(targetTimestamp: bigint): bigint {
    let now = BigInt(Date.now());
    while (now <= targetTimestamp) {
      now = BigInt(Date.now());
    }
    return now;
  }

  /**
   * 签发下一个全局唯一、时间趋势递增的 64-bit 雪花 ID 字符串
   *
   * @returns 十进制正整数字符串（EntityId）
   * @throws {Error} 检测到超过 5ms 的严重系统时钟回拨时拒绝签发，防止主键碰撞
   */
  public nextId(): EntityId {
    let timestamp = BigInt(Date.now());

    // 为什么需要回拨保护：容器宿主机偶发 NTP 校时可能导致时钟倒退，若直接放行在相同毫秒序列下会产生重复主键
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
 * 使用当前进程默认节点生成器签发一个 64-bit 雪花 ID
 *
 * @returns 64-bit 雪花 ID 字符串
 */
export function generateId(): EntityId {
  return defaultGenerator.nextId();
}

/**
 * 运行时校验并作为 TypeScript 类型谓词收窄输入为合法 `EntityId`
 *
 * @param value 待校验的未知参数（路径参数、查询参数或表单字段）
 * @returns 合法正整数字符串返回 true，同时将类型收窄为 EntityId
 */
export function isValidEntityId(value: unknown): value is EntityId {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  return ENTITY_ID_REGEX.test(String(value));
}
