/*
 * @Description: 用户关注关系表模型（64-bit 非自增雪花 ID，唯一关注对，零物理外键）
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

const UserFollow = sequelize.define(
  'userFollow',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '关注记录雪花 ID'
    },
    followerId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('followerId'),
      comment: '关注发起人雪花 ID'
    },
    followingId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('followingId'),
      comment: '被关注人雪花 ID'
    }
  },
  {
    tableName: 'user_follows',
    timestamps: true,
    updatedAt: false,
    paranoid: false
  }
);

UserFollow.associate = (models) => {
  UserFollow.belongsTo(models.user, {
    foreignKey: 'followerId',
    as: 'follower',
    constraints: false
  });
  UserFollow.belongsTo(models.user, {
    foreignKey: 'followingId',
    as: 'following',
    constraints: false
  });
};

module.exports = UserFollow;
