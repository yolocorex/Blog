/*
 * @Description: 数据字典明细表模型（64-bit 雪花非自增主键、逻辑外键关联 dict_types）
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

const DictItem = sequelize.define(
  'dictItem',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '字典项分布式雪花 ID'
    },
    dictTypeId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      get: snowflakeGetter('dictTypeId'),
      comment: '所属字典类型雪花 ID'
    },
    label: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '展示文本'
    },
    value: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '存储值'
    },
    color: {
      type: DataTypes.STRING(32),
      allowNull: false,
      defaultValue: 'default',
      comment: '徽章颜色'
    },
    isDefault: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否默认项'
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
    },
    remark: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '备注说明'
    }
  },
  {
    tableName: 'dict_items',
    paranoid: false,
    indexes: [
      {
        name: 'uk_dict_items_type_value',
        unique: true,
        fields: ['dict_type_id', 'value']
      },
      {
        name: 'idx_dict_items_type_sort',
        fields: ['dict_type_id', 'is_enabled', 'sort_order', 'id']
      }
    ]
  }
);

DictItem.associate = (models) => {
  DictItem.belongsTo(models.dictType, {
    foreignKey: 'dictTypeId',
    as: 'dictType',
    constraints: false
  });
};

module.exports = DictItem;
