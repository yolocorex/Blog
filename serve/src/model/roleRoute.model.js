/*
 * @Description: 角色与菜单路由 N:N 关联表模型（复合主键 + 逻辑外键 constraints: false）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');

function snowflakeGetter(field) {
  return function getSnowflakeString() {
    const val = this.getDataValue(field);
    return val === null || val === undefined ? null : String(val);
  };
}

const RoleRoute = sequelize.define(
  'roleRoute',
  {
    roleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      allowNull: false,
      get: snowflakeGetter('roleId'),
      comment: '角色雪花 ID'
    },
    routeId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      allowNull: false,
      get: snowflakeGetter('routeId'),
      comment: '路由雪花 ID'
    }
  },
  {
    tableName: 'role_routes',
    timestamps: true,
    updatedAt: false,
    paranoid: false,
    indexes: [
      {
        name: 'idx_role_routes_route_id',
        fields: ['route_id', 'role_id']
      }
    ]
  }
);

module.exports = RoleRoute;
