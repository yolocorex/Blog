/**
 * @fileoverview NestJS 自定义装饰器反射元数据 Key 常量集
 */
export const IS_PUBLIC_KEY = 'yolo:auth:isPublic';
export const IS_OPTIONAL_AUTH_KEY = 'yolo:auth:isOptional';
export const ROLES_KEY = 'yolo:rbac:roles';
export const PERMISSIONS_KEY = 'yolo:rbac:permissions';
export const MIN_ROLE_LEVEL_KEY = 'yolo:rbac:minRoleLevel';
export const AUDIT_LOG_KEY = 'yolo:audit:metadata';
export const RATE_LIMIT_KEY = 'yolo:ratelimit:metadata';
export const RESPONSE_MESSAGE_KEY = 'yolo:response:message';
export const SKIP_ENVELOPE_KEY = 'yolo:response:skipEnvelope';
