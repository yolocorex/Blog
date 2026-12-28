/**
 * @fileoverview 全局配置模块（封装 @nestjs/config 并启用启动期环境变量 Fail-Fast 校验）
 */
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.validation';

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: (raw) => validateEnv(raw as Record<string, string | undefined>)
    })
  ],
  exports: [ConfigModule]
})
export class AppConfigModule {}
