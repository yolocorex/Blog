/**
 * @fileoverview 企业级 HTTP 安全防御响应头中间件（对标 Helmet 核心防护基线）
 */
import type { NextFunction, Request, Response } from 'express';

/**
 * 为所有 HTTP 响应注入防 MIME 嗅探、防点击劫持、最小权限策略及生产 HSTS 头
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
}
