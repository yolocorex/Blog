/**
 * @fileoverview 站内信通知类型与目标资源类型枚举常量（跨模块零耦合共享契约）
 */
export const NOTIFICATION_TYPE = Object.freeze({
  COMMENT_ARTICLE: 1,
  REPLY_COMMENT: 2,
  FAVORITE_ARTICLE: 3,
  LIKE_COMMENT: 4,
  DIRECT_MESSAGE: 5,
  SYSTEM_ANNOUNCEMENT: 6,
  FOLLOW_USER: 7,
  FRIEND_REQUEST: 8,
  FRIEND_ACCEPTED: 9
} as const);

export const NOTIFICATION_TARGET_TYPE = Object.freeze({
  ARTICLE: 1,
  COMMENT: 2,
  DM_CONVERSATION: 3,
  ANNOUNCEMENT: 4,
  USER: 5
} as const);

export type NotificationTypeValue = (typeof NOTIFICATION_TYPE)[keyof typeof NOTIFICATION_TYPE];
export type NotificationTargetTypeValue =
  (typeof NOTIFICATION_TARGET_TYPE)[keyof typeof NOTIFICATION_TARGET_TYPE];
