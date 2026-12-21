/*
 * @Author: yolo
 * @Date: 2025-06-23 21:39:52
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:30:00
 * @FilePath: /Blog/serve/src/app/app.js
 * @Description: Koa 应用装配入口（安全响应头、链路追踪、顶层异常兜底、请求体大小限制、统一响应与路由挂载）
 */

const Koa = require('koa');
const { koaBody } = require('koa-body');

const errHandler = require('./errHandler.js');
const { requestIdMiddleware } = require('../middleware/requestId.middleware.js');
const { securityHeadersMiddleware } = require('../middleware/securityHeaders.middleware.js');
const { errorCatchMiddleware } = require('../middleware/errorCatch.middleware.js');
const { responseMiddleware } = require('../common/response.js');
const router = require('../router/index.js');

const app = new Koa();

// 信任反向代理头（Nginx / Vite Proxy），用于限流与审计获取真实客户端 IP
app.proxy = true;

// 1. 请求追踪与访问日志
app.use(requestIdMiddleware);
// 2. 企业级 HTTP 安全响应头
app.use(securityHeadersMiddleware);
// 3. 顶层未捕获异常兜底
app.use(errorCatchMiddleware);
// 4. 挂载 ctx.ok 统一响应方法
app.use(responseMiddleware);
// 5. 解析 JSON / Form 请求体并施加严格体积上限（Multipart 文件上传交由路由级 uploadMiddleware 处理）
app.use(
  koaBody({
    parsedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],
    jsonLimit: '2mb',
    formLimit: '2mb',
    textLimit: '2mb'
  })
);

// 6. 挂载全部自动扫描路由与 405 处理
app.use(router.routes());
app.use(router.allowedMethods());

// 7. 绑定统一异常事件处理器
app.on('error', errHandler);

module.exports = app;
