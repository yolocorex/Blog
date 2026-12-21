/*
 * @Description: 分类名称与路由标识唯一性前置校验中间件
 */
const { getCategoryInfo } = require('../service/category.service');
const { AppError } = require('../common/AppError');

/**
 * 校验分类名唯一性
 */
const verifyName = async (ctx, next) => {
  const { name } = ctx.request.body;
  const res = await getCategoryInfo({ name });
  if (res) {
    throw AppError.conflict('分类名已存在');
  }
  await next();
};

/**
 * 校验分类路由标识唯一性
 */
const verifySlug = async (ctx, next) => {
  const { slug } = ctx.request.body;
  const res = await getCategoryInfo({ slug });
  if (res) {
    throw AppError.conflict('分类路由标识已存在');
  }
  await next();
};

module.exports = { verifyName, verifySlug };
