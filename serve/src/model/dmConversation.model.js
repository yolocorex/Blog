/*
 * @Description: 用户一对一私聊会话模型（user_low_id < user_high_id 唯一规范对）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

function snowflakeGetter(field) {
  return function getSnowflakeString() {
    const val = this.getDataValue(field);
    return val === null || val === undefined ? null : String(val);
  };
}

const DmConversation = sequelize.define(
  'dmConversation',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '会话雪花 ID'
    },
    userLowId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('userLowId'),
      comment: '较小用户雪花 ID'
    },
    userHighId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('userHighId'),
      comment: '较大用户雪花 ID'
    },
    lastMessageId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('lastMessageId'),
      comment: '最后一条消息雪花 ID'
    },
    lastMessagePreview: {
      type: DataTypes.STRING(200),
      allowNull: false,
      defaultValue: '',
      comment: '最后消息预览'
    },
    lastMessageAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '最后消息时间'
    },
    userLowUnread: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '低 ID 方未读数'
    },
    userHighUnread: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '高 ID 方未读数'
    },
    userLowClearedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '低 ID 方删除/清空会话时间点'
    },
    userHighClearedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '高 ID 方删除/清空会话时间点'
    }
  },
  {
    tableName: 'dm_conversations',
    timestamps: true,
    paranoid: false
  }
);

DmConversation.associate = (models) => {
  DmConversation.belongsTo(models.user, {
    foreignKey: 'userLowId',
    as: 'userLow',
    constraints: false
  });
  DmConversation.belongsTo(models.user, {
    foreignKey: 'userHighId',
    as: 'userHigh',
    constraints: false
  });
};

module.exports = DmConversation;
