/*
 * @Description: 收藏夹批量操作参数校验规则
 */
const Joi = require('joi');
const { buildIdsArraySchema } = require('./common.validator');

module.exports = {
  toggleArticleFavoriteSchema: Joi.object({
    articleIds: buildIdsArraySchema('articleIds'),
    action: Joi.string().valid('add', 'remove').required().messages({
      'any.only': 'action必须是add或remove',
      'any.required': 'action不能为空'
    })
  })
};
