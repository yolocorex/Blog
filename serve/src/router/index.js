/*
 * @Description: 自动扫描并挂载业务路由模块（过滤非 .js 文件，并按开关隔离重构中的评论模块）
 */
const fs = require('fs');
const Router = require('koa-router');

const router = new Router();
const disableCommentModule = process.env.ENABLE_COMMENT_MODULE === 'false';

fs.readdirSync(__dirname).forEach((file) => {
  if (!file.endsWith('.js') || file === 'index.js') return;

  if (file === 'comment.router.js' && disableCommentModule) return;

  const routeModule = require('./' + file);
  router.use(routeModule.routes());
});

module.exports = router;
