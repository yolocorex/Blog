/*
 * @Description: 全站系统配置表模型（托管主题色预设等超管全局配置）
 */
const { DataTypes } = require('sequelize');
const sequelize = require('../db/sequelize');

const SiteSetting = sequelize.define(
  'siteSetting',
  {
    settingKey: {
      type: DataTypes.STRING(64),
      primaryKey: true,
      allowNull: false,
      comment: '配置唯一键'
    },
    settingValue: {
      type: DataTypes.STRING(512),
      allowNull: false,
      comment: '配置值'
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '',
      comment: '配置说明'
    },
    updatedBy: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
      get() {
        const val = this.getDataValue('updatedBy');
        return val === null || val === undefined ? null : String(val);
      },
      comment: '最后修改人雪花 ID'
    }
  },
  {
    tableName: 'site_settings',
    timestamps: true,
    paranoid: false
  }
);

module.exports = SiteSetting;
