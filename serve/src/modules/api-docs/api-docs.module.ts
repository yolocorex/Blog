/**
 * @fileoverview 站内结构化 API 文档模块（ApiDocsModule）
 */
import { Module } from '@nestjs/common';
import { ApiDocsController } from './api-docs.controller';

@Module({
  controllers: [ApiDocsController]
})
export class ApiDocsModule {}
