/**
 * @fileoverview 企业级 NestJS 根应用模块（AppModule）
 * @description
 *   统一编排基础设施层（环境变量强校验、Pino 链路日志、领域事件总线、PostgreSQL TypeORM 连接池、
 *   Redis/Single-Flight 热点缓存、安全加解密、原生 WebSocket 网关）、17 个高内聚业务领域模块，
 *   以及默认安全（Default-Deny）的全局守卫、AOP 审计拦截器与正交异常过滤器。
 */
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DomainEventsModule } from './common/events/domain-event-bus.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { PERMISSION_RESOLVER_TOKEN, RbacGuard } from './common/guards/rbac.guard';
import {
  AUDIT_LOG_WRITER_TOKEN,
  OperationLogInterceptor,
  type OperationLogWriteEntry
} from './common/interceptors/operation-log.interceptor';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';
import { LoggerModule } from './common/logger/app-logger.service';
import type { EntityId } from './common/types';
import { AppConfigModule } from './config/app-config.module';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './database/redis/redis.module';
import { InfraModule } from './infra/infra.module';
import { AnnouncementModule } from './modules/announcement/announcement.module';
import { ApiDocsModule } from './modules/api-docs/api-docs.module';
import { ArticleModule } from './modules/article/article.module';
import { AuthUserModule } from './modules/auth-user/auth-user.module';
import { AuthUserService } from './modules/auth-user/auth-user.service';
import { CategoryModule } from './modules/category/category.module';
import { CommentModule } from './modules/comment/comment.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DictModule } from './modules/dict/dict.module';
import { DmModule } from './modules/dm/dm.module';
import { FavoriteModule } from './modules/favorite/favorite.module';
import { FriendModule } from './modules/friend/friend.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationModule } from './modules/notification/notification.module';
import {
  OperationLogModule,
  OperationLogService
} from './modules/operation-log/operation-log.module';
import { RoleModule } from './modules/role/role.module';
import { RouteModule } from './modules/route/route.module';
import { SiteSettingModule } from './modules/site-setting/site-setting.module';
import { TagModule } from './modules/tag/tag.module';
import { RealtimeModule } from './realtime/realtime.module';

const optionalFeatureModules = process.env.ENABLE_COMMENT_MODULE === 'false' ? [] : [CommentModule];

@Module({
  imports: [
    // 1. 横切基础设施模块
    AppConfigModule,
    LoggerModule,
    DomainEventsModule,
    DatabaseModule,
    RedisModule,
    InfraModule,
    RealtimeModule,

    // 2. 业务领域模块（零循环依赖、单向分层）
    HealthModule,
    SiteSettingModule,
    RoleModule,
    RouteModule,
    DictModule,
    OperationLogModule,
    AuthUserModule,
    CategoryModule,
    TagModule,
    ArticleModule,
    FavoriteModule,
    NotificationModule,
    ...optionalFeatureModules,
    DmModule,
    FriendModule,
    AnnouncementModule,
    DashboardModule,
    ApiDocsModule
  ],
  providers: [
    // 依赖反转桥接：为底层 RbacGuard 注入带缓存的 RBAC 角色权限码查询器
    {
      provide: PERMISSION_RESOLVER_TOKEN,
      useFactory: (authUserService: AuthUserService) => {
        return (roleId?: EntityId) => authUserService.getRolePermissionCodes(roleId);
      },
      inject: [AuthUserService]
    },
    // 依赖反转桥接：为底层 OperationLogInterceptor 注入异步审计持久化器
    {
      provide: AUDIT_LOG_WRITER_TOKEN,
      useFactory: (opLogService: OperationLogService) => {
        return (entry: OperationLogWriteEntry) => opLogService.recordOperationLog(entry);
      },
      inject: [OperationLogService]
    },

    // 全局统一异常过滤器（12 个正交错误码映射 + 生产堆栈脱敏）
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter
    },

    // 全局守卫管道：1. 默认安全 JWT 鉴权 -> 2. RBAC 角色/权限校验 -> 3. Redis Lua 原子限流
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard
    },
    {
      provide: APP_GUARD,
      useClass: RbacGuard
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard
    },

    // 全局拦截器管道：1. Request-Id 追踪与耗时日志 -> 2. 响应信封包装 -> 3. AOP 操作审计采集
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestIdInterceptor
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseTransformInterceptor
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: OperationLogInterceptor
    }
  ]
})
export class AppModule {}
