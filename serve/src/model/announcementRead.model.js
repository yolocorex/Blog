/*
 * @Description: 系统公告用户已读回执模型（防重要公告重复弹窗打扰）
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

const AnnouncementRead = sequelize.define(
  'announcementRead',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '已读记录雪花 ID'
    },
    announcementId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('announcementId'),
      comment: '公告雪花 ID'
    },
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('userId'),
      comment: '用户雪花 ID'
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      comment: '已读时间'
    },
    isDeleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '用户是否已从本人站内信删除该公告'
    }
  },
  {
    tableName: 'announcement_reads',
    timestamps: false,
    paranoid: false
  }
);

AnnouncementRead.associate = (models) => {
  AnnouncementRead.belongsTo(models.announcement, {
    foreignKey: 'announcementId',
    as: 'announcement',
    constraints: false
  });
  AnnouncementRead.belongsTo(models.user, {
    foreignKey: 'userId',
    as: 'user',
    constraints: false
  });
};

module.exports = AnnouncementRead;
