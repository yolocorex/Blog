/*
 * @Description: 文章表模型（64-bit 雪花主键、状态/置顶/字数/发布时间扩展字段与 5 组高频复合索引）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

/**
 * 统一将 BIGINT 外键/主键读取为字符串，避免 JS Number 精度丢失
 *
 * @param {string} field 字段属性名
 * @returns {() => string | null} Sequelize getter
 */
function snowflakeGetter(field) {
  return function getSnowflakeString() {
    const val = this.getDataValue(field);
    return val === null || val === undefined ? null : String(val);
  };
}

const Article = sequelize.define(
  'article',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '文章分布式雪花 ID（非自增防遍历）'
    },
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('userId'),
      comment: '文章作者雪花 ID（外键关联 users.id）'
    },
    categoryId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get: snowflakeGetter('categoryId'),
      comment: '文章分类雪花 ID（外键关联 categories.id）'
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: false,
      comment: '文章标题'
    },
    summary: {
      type: DataTypes.STRING(500),
      allowNull: false,
      comment: '文章摘要'
    },
    content: {
      type: DataTypes.TEXT('medium'),
      allowNull: false,
      comment: '文章 Markdown 正文（列表查询须 exclude）'
    },
    coverImage: {
      type: DataTypes.STRING(500),
      allowNull: true,
      comment: '文章封面图 CDN 地址'
    },
    status: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
      comment: '文章状态：0 草稿 / 1 已发布 / 2 已归档 / 3 待审核 / 4 已驳回'
    },
    reviewRemark: {
      type: DataTypes.STRING(500),
      allowNull: true,
      defaultValue: null,
      comment: '审核备注或驳回原因'
    },
    reviewedBy: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      get: snowflakeGetter('reviewedBy'),
      comment: '审核人雪花 ID'
    },
    reviewedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '最近一次审核时间'
    },
    isTop: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否置顶展示'
    },
    publishedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '正式发布时间'
    },
    wordCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '正文统计字数（用于预计阅读时长计算）'
    },
    viewCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '累计浏览量'
    },
    favoriteCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '累计收藏量'
    },
    commentCount: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '累计评论量'
    }
  },
  {
    paranoid: false, // 保留硬删除语义，逻辑下架通过 status=2 归档实现
    indexes: [
      {
        name: 'idx_articles_status_created',
        fields: ['status', 'created_at', 'id']
      },
      {
        name: 'idx_articles_status_top_created',
        fields: ['status', 'is_top', 'created_at', 'id']
      },
      {
        name: 'idx_articles_status_view',
        fields: ['status', 'view_count', 'id']
      },
      {
        name: 'idx_articles_category_created',
        fields: ['category_id', 'status', 'created_at', 'id']
      },
      {
        name: 'idx_articles_user_created',
        fields: ['user_id', 'created_at', 'id']
      },
      {
        name: 'uk_articles_user_title',
        unique: true,
        fields: ['user_id', 'title']
      }
    ]
  }
);

Article.associate = (models) => {
  Article.belongsTo(models.user, {
    foreignKey: 'userId',
    as: 'user',
    constraints: false
  });

  Article.belongsTo(models.category, {
    foreignKey: 'categoryId',
    as: 'category',
    constraints: false
  });

  Article.belongsToMany(models.tag, {
    through: models.articleTag,
    foreignKey: 'articleId',
    otherKey: 'tagId',
    as: 'tags',
    constraints: false
  });

  Article.hasMany(models.favorite, {
    foreignKey: 'articleId',
    as: 'favorites',
    constraints: false
  });
};

module.exports = Article;
