/*
 * @Description: 校验用户评论禁言状态中间件
 */
const { AppError } = require('../common/AppError');

const verifyBanned = async (ctx, next) => {
  const { banned } = ctx.state.user;
  if (banned) {
    throw AppError.forbidden('您已被禁言，请文明留言');
  }
  await next();
};

module.exports = {
  verifyBanned
};
