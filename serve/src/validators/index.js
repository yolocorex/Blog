/*
 * @Description: 聚合导出全站分领域 Joi 校验规则
 */
const common = require('./common.validator');
const user = require('./user.validator');
const article = require('./article.validator');
const category = require('./category.validator');
const tag = require('./tag.validator');
const favorite = require('./favorite.validator');
const route = require('./route.validator');
const comment = require('./comment.validator');
const operationLog = require('./operationLog.validator');

module.exports = {
  ...common,
  ...user,
  ...article,
  ...category,
  ...tag,
  ...favorite,
  ...route,
  ...comment,
  ...operationLog
};
