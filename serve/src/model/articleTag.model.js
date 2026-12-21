/*
 * @Description: 文章-标签关联中间表模型（复合主键 + 反向覆盖索引 idx_article_tags_tag_article）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');

const ArticleTag = sequelize.define(
  'articleTag',
  {
    articleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      allowNull: false,
      get() {
        const val = this.getDataValue('articleId');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '文章雪花 ID（外键关联 articles.id）'
    },
    tagId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      allowNull: false,
      get() {
        const val = this.getDataValue('tagId');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '标签雪花 ID（外键关联 tags.id）'
    }
  },
  {
    paranoid: false,
    indexes: [
      {
        // 反向覆盖索引：加速按标签筛选文章、统计标签文章数与检查标签使用态
        name: 'idx_article_tags_tag_article',
        fields: ['tag_id', 'article_id']
      }
    ]
  }
);

ArticleTag.associate = (models) => {
  ArticleTag.belongsTo(models.article, {
    foreignKey: 'articleId',
    as: 'article',
    constraints: false
  });

  ArticleTag.belongsTo(models.tag, {
    foreignKey: 'tagId',
    as: 'tag',
    constraints: false
  });
};

module.exports = ArticleTag;
