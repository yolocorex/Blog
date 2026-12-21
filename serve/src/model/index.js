/*
 * @Description: 自动扫描并加载所有 Sequelize 模型，延迟执行 associate 解除循环依赖
 */
const fs = require('fs');
const path = require('path');
const sequelize = require('../db/sequelize');

const db = {};

// 仅扫描 .js 模型文件，防止 .DS_Store 等非代码文件导致 require 崩溃
fs.readdirSync(__dirname)
  .filter((file) => file.endsWith('.js') && file !== 'index.js')
  .forEach((file) => {
    const model = require(path.join(__dirname, file));
    db[model.name] = model;
  });

Object.keys(db).forEach((modelName) => {
  if (typeof db[modelName].associate === 'function') {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;

module.exports = db;
