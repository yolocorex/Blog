/*
 * @Description: 动态路由表模型（64-bit 雪花主键、显式 categoryId 索引列消除 JSON_EXTRACT 全表扫、支持排序与启用开关）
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

const Route = sequelize.define(
  'route',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '路由分布式雪花 ID（非自增）'
    },
    path: {
      type: DataTypes.STRING(128),
      allowNull: false,
      unique: true,
      comment: '前端页面路径（唯一）'
    },
    name: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '路由名称（唯一）'
    },
    component: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '前端 componentMap 映射组件名'
    },
    permissionCode: {
      type: DataTypes.STRING(64),
      allowNull: true,
      defaultValue: null,
      unique: true,
      comment: '权限唯一编码（如 admin:roles）'
    },
    categoryId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      get: snowflakeGetter('categoryId'),
      comment: '关联分类雪花 ID（仅分类路由有值，建立唯一索引替代 JSON_EXTRACT 全表扫）'
    },
    meta: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: {},
      comment: '路由元信息（title / icon / type / categoryId 等）'
    },
    nodeType: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'menu',
      comment: '节点类型：menu 菜单 / page 页面 / button 按钮权限'
    },
    parentId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      defaultValue: null,
      get: snowflakeGetter('parentId'),
      comment: '父级路由雪花 ID'
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      comment: '菜单展示排序权重（数值越小越靠前）'
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      comment: '是否启用下发该路由'
    },
    isBuiltin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否系统内置路由（内置不可删除）'
    }
  },
  {
    paranoid: false,
    indexes: [
      {
        name: 'uk_routes_category_id',
        unique: true,
        fields: ['category_id']
      },
      {
        name: 'idx_routes_enabled_sort',
        fields: ['is_enabled', 'parent_id', 'sort_order', 'id']
      }
    ]
  }
);

Route.associate = (models) => {
  Route.hasMany(models.route, {
    foreignKey: 'parentId',
    as: 'children',
    constraints: false
  });
  Route.belongsToMany(models.role, {
    through: models.roleRoute,
    foreignKey: 'routeId',
    otherKey: 'roleId',
    as: 'roles',
    constraints: false
  });
};

module.exports = Route;
