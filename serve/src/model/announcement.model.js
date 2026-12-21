/*
 * @Description: 系统公告模型（支持草稿/发布/下线、置顶、级别、横幅/弹窗展示与有效期）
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

const Announcement = sequelize.define(
  'announcement',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '公告雪花 ID'
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: false,
      comment: '公告标题'
    },
    summary: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '横幅摘要'
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
      comment: '公告正文'
    },
    level: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'info',
      comment: '公告级别：info / warning / important'
    },
    displayMode: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'banner',
      comment: '展示模式：banner / modal / both'
    },
    isPinned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否置顶'
    },
    status: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '状态：0 草稿 / 1 已发布 / 2 已下线'
    },
    publishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '发布时间'
    },
    startsAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '定时生效时间（NULL 表示发布即生效）'
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '过期时间'
    },
    publisherId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('publisherId'),
      comment: '发布人雪花 ID'
    }
  },
  {
    tableName: 'announcements',
    timestamps: true,
    paranoid: true
  }
);

Announcement.associate = (models) => {
  Announcement.belongsTo(models.user, {
    foreignKey: 'publisherId',
    as: 'publisher',
    constraints: false
  });
};

module.exports = Announcement;
