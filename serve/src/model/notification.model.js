/*
 * @Description: 站内通知表模型（64-bit 雪花主键、6 类互动/系统通知与未读查询复合索引）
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

const Notification = sequelize.define(
  'notification',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '通知分布式雪花 ID（非自增）'
    },
    fromUserId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('fromUserId'),
      comment: '发送者用户雪花 ID'
    },
    toUserId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('toUserId'),
      comment: '接收者用户雪花 ID'
    },
    commentId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('commentId'),
      comment: '关联评论雪花 ID'
    },
    articleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('articleId'),
      comment: '关联文章雪花 ID'
    },
    type: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      comment: '通知类型：1 评论 / 2 回复 / 3 收藏 / 4 点赞 / 5 私聊 / 6 系统公告'
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: false,
      defaultValue: '',
      comment: '通知标题'
    },
    content: {
      type: DataTypes.STRING(500),
      allowNull: true,
      comment: '通知摘要文案'
    },
    targetType: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      comment: '目标实体类型：1 文章 / 2 评论 / 3 私聊会话 / 4 系统公告'
    },
    targetId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('targetId'),
      comment: '目标实体雪花 ID'
    },
    extra: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: '前端深链扩展信息'
    },
    isRead: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '是否已读：0 未读 / 1 已读'
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '已读时间'
    }
  },
  {
    indexes: [
      {
        name: 'idx_notifications_to_read_type_created',
        fields: ['to_user_id', 'is_read', 'type', 'created_at']
      }
    ]
  }
);

Notification.associate = (models) => {
  Notification.belongsTo(models.user, {
    foreignKey: 'fromUserId',
    as: 'sender',
    constraints: false
  });

  Notification.belongsTo(models.user, {
    foreignKey: 'toUserId',
    as: 'receiver',
    constraints: false
  });

  Notification.belongsTo(models.article, {
    foreignKey: 'articleId',
    as: 'article',
    constraints: false
  });

  Notification.belongsTo(models.comment, {
    foreignKey: 'commentId',
    as: 'comment',
    constraints: false
  });
};

module.exports = Notification;
