/*
 * @Description: 标签名唯一性前置校验中间件
 */
const { AppError } = require('../common/AppError');
const { getTagInfo } = require('../service/tag.service');

/**
 * 校验文章标签名唯一性
 */
const verifyTag = async (ctx, next) => {
  const { name } = ctx.request.body;
  const res = await getTagInfo({ name });
  if (res) {
    throw AppError.conflict('标签名已存在');
  }
  await next();
};

module.exports = {
  verifyTag
};
