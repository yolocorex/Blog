/*
 * @Description: 数据字典类型表模型（64-bit 雪花非自增主键）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

const DictType = sequelize.define(
  'dictType',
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
      comment: '字典类型分布式雪花 ID'
    },
    code: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '字典唯一编码'
    },
    name: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '字典名称'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '用途说明'
    },
    isBuiltin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否内置'
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: '是否启用'
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '排序权重'
    }
  },
  {
    tableName: 'dict_types',
    paranoid: false,
    indexes: [
      {
        name: 'idx_dict_types_enabled_sort',
        fields: ['is_enabled', 'sort_order', 'id']
      }
    ]
  }
);

DictType.associate = (models) => {
  DictType.hasMany(models.dictItem, {
    foreignKey: 'dictTypeId',
    as: 'items',
    constraints: false
  });
};

module.exports = DictType;
