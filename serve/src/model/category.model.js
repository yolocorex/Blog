/*
 * @Description: 文章分类表模型（64-bit 雪花主键、排序权重与描述扩展字段）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

const Category = sequelize.define(
  'category',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get() {
        const val = this.getDataValue('id');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '分类分布式雪花 ID（非自增）'
    },
    name: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '分类名称（唯一）'
    },
    slug: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '前端路由标识（唯一）'
    },
    icon: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '分类图标标识'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: '分类简介描述'
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '排序权重（数值越小越靠前）'
    }
  },
  {
    paranoid: false,
    indexes: [
      {
        name: 'idx_categories_sort',
        fields: ['sort_order', 'id']
      }
    ]
  }
);

Category.associate = (models) => {
  Category.hasMany(models.article, {
    foreignKey: 'categoryId',
    as: 'articles',
    constraints: false
  });
};

module.exports = Category;
