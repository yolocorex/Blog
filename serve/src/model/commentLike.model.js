/*
 * @Description: 评论点赞关联模型（64-bit 雪花主键 + comment_id/user_id 联合唯一索引）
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

const CommentLike = sequelize.define(
  'commentLike',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '点赞记录雪花 ID'
    },
    commentId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('commentId'),
      comment: '评论雪花 ID'
    },
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('userId'),
      comment: '点赞用户雪花 ID'
    }
  },
  {
    tableName: 'comment_likes',
    timestamps: true,
    updatedAt: false,
    paranoid: false
  }
);

CommentLike.associate = (models) => {
  CommentLike.belongsTo(models.comment, {
    foreignKey: 'commentId',
    as: 'comment',
    constraints: false
  });
  CommentLike.belongsTo(models.user, {
    foreignKey: 'userId',
    as: 'user',
    constraints: false
  });
};

module.exports = CommentLike;
