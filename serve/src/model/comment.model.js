/*
 * @Description: 评论表模型（64-bit 雪花主键、置顶、点赞/回复原子计数、审核状态与逻辑外键）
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

const Comment = sequelize.define(
  'comment',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '评论分布式雪花 ID（非自增）'
    },
    articleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('articleId'),
      comment: '所属文章雪花 ID'
    },
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('userId'),
      comment: '评论作者雪花 ID'
    },
    level: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      comment: '评论层级：1 一级评论 / 2 二级回复'
    },
    rootCommentId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('rootCommentId'),
      comment: '所属一级评论雪花 ID'
    },
    parentId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('parentId'),
      comment: '直接回复的父评论雪花 ID'
    },
    replyToUserId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('replyToUserId'),
      comment: '被回复用户雪花 ID'
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
      comment: '评论正文内容'
    },
    images: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null,
      comment: '评论附图 URL 数组（最多 3 张）'
    },
    isTop: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否置顶一级评论'
    },
    likeCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '点赞计数'
    },
    replyCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '一级评论下二级回复总数'
    },
    status: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
      comment: '评论状态：1 正常展示 / 0 管理员隐藏'
    }
  },
  {
    indexes: [
      {
        name: 'idx_comments_article_status_top',
        fields: ['article_id', 'level', 'status', 'is_top', 'created_at']
      },
      {
        name: 'idx_comments_root',
        fields: ['root_comment_id', 'created_at']
      }
    ]
  }
);

Comment.associate = (models) => {
  Comment.belongsTo(models.article, {
    foreignKey: 'articleId',
    as: 'article',
    constraints: false
  });

  Comment.belongsTo(models.user, {
    foreignKey: 'userId',
    as: 'user',
    constraints: false
  });

  Comment.belongsTo(models.user, {
    foreignKey: 'replyToUserId',
    as: 'replyToUser',
    constraints: false
  });
};

module.exports = Comment;
