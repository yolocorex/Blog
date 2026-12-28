/**
 * @fileoverview 全局 Redis 与高并发缓存模块
 */
import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { RedisService } from './redis.service';

@Global()
@Module({
  providers: [RedisService, CacheService],
  exports: [RedisService, CacheService]
})
export class RedisModule {}
