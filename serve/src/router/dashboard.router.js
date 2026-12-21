/*
 * @Description: 后台管理仪表盘统计路由（/api/v1/admin/dashboard）
 */
const Router = require('koa-router');

const { auth, hadAdminPermission } = require('../middleware/auth.middleware.js');
const { stats } = require('../controller/dashboard.controller.js');

const router = new Router({ prefix: '/api/v1/admin/dashboard' });

// 获取当前管理员仪表盘统计数据
router.get('/stats', auth, hadAdminPermission(2), stats);

module.exports = router;
