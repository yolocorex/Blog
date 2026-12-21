/*
 * @Description: 收藏记录表模型（64-bit 雪花主键、用户-文章唯一约束与游标分页覆盖索引）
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

const Favorite = sequelize.define(
  'favorite',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '收藏记录分布式雪花 ID（非自增）'
    },
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('userId'),
      comment: '收藏用户雪花 ID'
    },
    articleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('articleId'),
      comment: '收藏文章雪花 ID'
    }
  },
  {
    paranoid: false,
    indexes: [
      {
        name: 'uk_favorites_user_article',
        unique: true,
        fields: ['user_id', 'article_id']
      },
      {
        name: 'idx_favorites_user_created',
        fields: ['user_id', 'created_at', 'id']
      },
      {
        name: 'idx_favorites_article',
        fields: ['article_id']
      }
    ]
  }
);

Favorite.associate = (models) => {
  Favorite.belongsTo(models.article, {
    foreignKey: 'articleId',
    as: 'article',
    constraints: false
  });

  Favorite.belongsTo(models.user, {
    foreignKey: 'userId',
    as: 'user',
    constraints: false
  });
};

module.exports = Favorite;
