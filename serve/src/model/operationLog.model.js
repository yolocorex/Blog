/*
 * @Description: 操作审计日志模型（64-bit 雪花非自增主键、不可篡改硬记录、多维审计查询索引）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

const OperationLog = sequelize.define(
  'operationLog',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get() {
        const val = this.getDataValue('id');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '操作日志分布式雪花 ID（非自增）'
    },
    requestId: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: '',
      comment: '全链路追踪 ID（对应响应头 X-Request-Id 与 pino 技术日志）'
    },
    operatorId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      get() {
        const val = this.getDataValue('operatorId');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '操作人用户雪花 ID（匿名/登录失败场景可空）'
    },
    operatorName: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: 'anonymous',
      comment: '操作人用户名快照（防改名或删除后审计失真）'
    },
    operatorRole: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      comment: '操作人角色等级：1 超管 / 2 普管 / 3 普通用户 / 4 游客'
    },
    module: {
      type: DataTypes.STRING(32),
      allowNull: false,
      comment: '业务模块（auth/user/article/category/tag/route/upload/audit）'
    },
    action: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '动作标识（login/logout/create/update/delete/batch_delete/import/export 等）'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '人类可读的操作摘要说明'
    },
    targetType: {
      type: DataTypes.STRING(32),
      allowNull: true,
      defaultValue: null,
      comment: '目标资源类型（user/article/category/tag/route/operation_log）'
    },
    targetId: {
      type: DataTypes.STRING(128),
      allowNull: true,
      defaultValue: null,
      comment: '目标资源 ID 或批量操作 ID 摘要'
    },
    httpMethod: {
      type: DataTypes.STRING(10),
      allowNull: false,
      comment: 'HTTP 请求方法'
    },
    requestPath: {
      type: DataTypes.STRING(255),
      allowNull: false,
      comment: 'HTTP 请求路径'
    },
    requestParams: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,
      comment: '深度脱敏与长度截断后的请求入参快照'
    },
    status: {
      type: DataTypes.TINYINT(1),
      allowNull: false,
      defaultValue: 1,
      comment: '执行结果：1 成功 / 0 失败'
    },
    errorCode: {
      type: DataTypes.STRING(16),
      allowNull: true,
      defaultValue: null,
      comment: '失败时的正交错误码（ErrorCode）'
    },
    errorMessage: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: '失败摘要文案'
    },
    ip: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: '',
      comment: '客户端真实 IP'
    },
    userAgent: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: '',
      comment: '客户端 User-Agent 截断信息'
    },
    durationMs: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '本次操作耗时（毫秒）'
    }
  },
  {
    tableName: 'operation_logs',
    paranoid: false,
    timestamps: true,
    updatedAt: false,
    indexes: [
      {
        name: 'idx_oplog_created_id',
        fields: ['created_at', 'id']
      },
      {
        name: 'idx_oplog_operator_created',
        fields: ['operator_id', 'created_at']
      },
      {
        name: 'idx_oplog_module_action_created',
        fields: ['module', 'action', 'created_at']
      },
      {
        name: 'idx_oplog_status_created',
        fields: ['status', 'created_at']
      },
      {
        name: 'idx_oplog_request_id',
        fields: ['request_id']
      }
    ]
  }
);

module.exports = OperationLog;
