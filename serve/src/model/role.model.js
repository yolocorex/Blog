/*
 * @Description: RBAC 角色定义表模型（64-bit 雪花非自增主键、逻辑外键关联 role_routes 与 users）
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

const Role = sequelize.define(
  'role',
  {
    id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: () => generateId(),
      get: snowflakeGetter('id'),
      comment: '角色分布式雪花 ID（非自增）'
    },
    code: {
      type: DataTypes.STRING(32),
      allowNull: false,
      unique: true,
      comment: '角色唯一编码（如 super_admin / admin / user / guest）'
    },
    name: {
      type: DataTypes.STRING(64),
      allowNull: false,
      comment: '角色中文名称'
    },
    level: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 3,
      unique: true,
      comment: '权限等级（数值越小权限越高）'
    },
    dataScope: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'SELF',
      comment: '默认数据范围：ALL / SELF'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '角色说明'
    },
    isBuiltin: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否系统内置角色'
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
    tableName: 'roles',
    paranoid: false,
    indexes: [
      {
        name: 'idx_roles_enabled_sort',
        fields: ['is_enabled', 'sort_order', 'id']
      }
    ]
  }
);

Role.associate = (models) => {
  Role.hasMany(models.user, {
    foreignKey: 'roleId',
    as: 'users',
    constraints: false
  });
  Role.belongsToMany(models.route, {
    through: models.roleRoute,
    foreignKey: 'roleId',
    otherKey: 'routeId',
    as: 'routes',
    constraints: false
  });
};

module.exports = Role;
