/*
 * @Description: 通用 Joi 请求参数校验中间件（统一抛出 40000 参数错误）
 */
const { AppError } = require('../common/AppError');

/**
 * 构造校验接口报文参数的 Koa 中间件
 */
const joiValidate = (rules) => {
  return async (ctx, next) => {
    const verifyData = ctx.request.method === 'GET' ? ctx.query : ctx.request.body;

    const { error } = rules.validate(verifyData);
    if (error) {
      const errorMessages = error.details.map((detail) => detail.message);
      throw AppError.badRequest(errorMessages.join('；'));
    }

    await next();
  };
};

module.exports = {
  joiValidate
};
