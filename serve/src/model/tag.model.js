/*
 * @Description: 文章标签表模型（64-bit 雪花主键、内置标签标识与复合查询索引）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

const Tag = sequelize.define(
  'tag',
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
      comment: '标签分布式雪花 ID（非自增）'
    },
    name: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '标签名称（唯一）'
    },
    isBuiltin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否系统内置标签'
    }
  },
  {
    paranoid: false,
    indexes: [
      {
        name: 'idx_tags_builtin_created',
        fields: ['is_builtin', 'created_at']
      }
    ]
  }
);

Tag.associate = (models) => {
  Tag.belongsToMany(models.article, {
    through: models.articleTag,
    foreignKey: 'tagId',
    otherKey: 'articleId',
    as: 'articles',
    constraints: false
  });
};

module.exports = Tag;
