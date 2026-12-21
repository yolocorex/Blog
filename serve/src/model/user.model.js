/*
 * @Description: 用户表模型（64-bit 雪花非自增主键、软删除、最后登录时间与个人简介扩展位）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');
const { generateId } = require('../common/idGenerator');

const User = sequelize.define(
  'user',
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
      comment: '用户分布式雪花 ID（非自增防遍历）'
    },
    username: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      comment: '用户名（唯一）'
    },
    email: {
      type: DataTypes.STRING(128),
      allowNull: false,
      unique: true,
      comment: '绑定邮箱（唯一）'
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
      comment: 'bcrypt 密码哈希'
    },
    avatar: {
      type: DataTypes.STRING(500),
      allowNull: true,
      defaultValue: null,
      comment: '用户头像 CDN 地址'
    },
    bio: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: '个人简介（扩展字段）'
    },
    githubUrl: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: 'GitHub 主页地址'
    },
    giteeUrl: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: 'Gitee 主页地址'
    },
    roleId: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      defaultValue: '3',
      get() {
        const val = this.getDataValue('roleId');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '角色雪花 ID（逻辑外键 roles.id，默认 3 普通用户）'
    },
    banned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否禁言（true 禁言 / false 正常）'
    },
    bannedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '禁言到期时间（banned=true 且为 NULL 表示永久禁言）'
    },
    banReason: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: '禁言原因'
    },
    isLocked: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否锁定禁止登录（true 锁定 / false 正常）'
    },
    lockType: {
      type: DataTypes.STRING(16),
      allowNull: true,
      defaultValue: null,
      comment: '锁定类型：auto 防暴破自动锁定 / manual 管理员手动锁定'
    },
    lockedUntil: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '锁定到期时间（isLocked=true 且为 NULL 表示永久锁定）'
    },
    lockReason: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
      comment: '账户锁定原因'
    },
    failedLoginAttempts: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '当前连续登录失败次数'
    },
    lastLoginAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
      comment: '最近登录时间'
    },
    lastLoginIp: {
      type: DataTypes.STRING(64),
      allowNull: true,
      defaultValue: null,
      comment: '最近登录 IP（安全审计）'
    }
  },
  {
    indexes: [
      {
        name: 'idx_users_role_id_deleted_created',
        fields: ['role_id', 'deleted_at', 'created_at']
      },
      {
        name: 'idx_users_locked_until',
        fields: ['is_locked', 'locked_until']
      }
    ]
  }
);

User.associate = (models) => {
  User.belongsTo(models.role, {
    foreignKey: 'roleId',
    as: 'roleInfo',
    constraints: false
  });
  User.hasMany(models.article, {
    foreignKey: 'userId',
    as: 'articles',
    constraints: false
  });
};

module.exports = User;
