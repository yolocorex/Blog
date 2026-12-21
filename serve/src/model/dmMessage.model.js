/*
 * @Description: 用户私聊消息明细模型（64-bit 雪花主键 + 软删除 + 已读状态）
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

const DmMessage = sequelize.define(
  'dmMessage',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '消息雪花 ID'
    },
    conversationId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('conversationId'),
      comment: '所属会话雪花 ID'
    },
    senderId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('senderId'),
      comment: '发送者雪花 ID'
    },
    receiverId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('receiverId'),
      comment: '接收者雪花 ID'
    },
    content: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      comment: '私聊文本内容'
    },
    isRead: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否已读'
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '已读时间'
    },
    deletedBySender: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '发送者是否单边删除'
    },
    deletedByReceiver: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '接收者是否单边删除'
    }
  },
  {
    tableName: 'dm_messages',
    timestamps: true,
    paranoid: true
  }
);

DmMessage.associate = (models) => {
  DmMessage.belongsTo(models.dmConversation, {
    foreignKey: 'conversationId',
    as: 'conversation',
    constraints: false
  });
  DmMessage.belongsTo(models.user, {
    foreignKey: 'senderId',
    as: 'sender',
    constraints: false
  });
  DmMessage.belongsTo(models.user, {
    foreignKey: 'receiverId',
    as: 'receiver',
    constraints: false
  });
};

module.exports = DmMessage;
