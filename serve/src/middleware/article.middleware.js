/*
 * @Description: 文章唯一性前置校验中间件
 */
const { AppError } = require('../common/AppError');
const { getArticleInfo } = require('../service/article.service');

/**
 * 校验同一作者下文章标题唯一性
 */
const verifyArticle = async (ctx, next) => {
  const { title } = ctx.request.body;
  const { userId } = ctx.state.user;
  const { id } = ctx.request.params;

  const res = await getArticleInfo({ id, userId, title });
  if (res) {
    throw AppError.conflict('文章标题已存在');
  }

  await next();
};

module.exports = {
  verifyArticle
};
