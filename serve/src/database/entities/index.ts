/**
 * @fileoverview 21 张业务表 TypeORM 实体静态强类型注册表
 * @description
 *   显式静态导出全部实体类，替代历史动态 `fs.readdirSync` 反射扫描，
 *   保障编译期 100% 类型推导、跳转定义与生产编译产物零扩展名加载故障。
 */
import {
  ArticleEntity,
  ArticleTagEntity,
  CategoryEntity,
  FavoriteEntity,
  TagEntity,
  UserFollowEntity
} from './content.entities';
import {
  DictItemEntity,
  DictTypeEntity,
  OperationLogEntity,
  SiteSettingEntity
} from './governance.entities';
import { RoleEntity, RoleRouteEntity, RouteEntity, UserEntity } from './rbac.entities';
import {
  AnnouncementEntity,
  AnnouncementReadEntity,
  CommentEntity,
  CommentLikeEntity,
  DmConversationEntity,
  DmMessageEntity,
  FriendRequestEntity,
  FriendshipEntity,
  NotificationEntity
} from './social.entities';

export {
  AnnouncementEntity,
  AnnouncementReadEntity,
  ArticleEntity,
  ArticleTagEntity,
  CategoryEntity,
  CommentEntity,
  CommentLikeEntity,
  DictItemEntity,
  DictTypeEntity,
  DmConversationEntity,
  DmMessageEntity,
  FavoriteEntity,
  FriendRequestEntity,
  FriendshipEntity,
  NotificationEntity,
  OperationLogEntity,
  RoleEntity,
  RoleRouteEntity,
  RouteEntity,
  SiteSettingEntity,
  TagEntity,
  UserEntity,
  UserFollowEntity
};

export type { RouteMetaJson } from './rbac.entities';

/** TypeORM DataSource 与全局 Repository 注册列表（共 23 张业务表） */
export const ALL_ENTITIES = [
  RoleEntity,
  UserEntity,
  RouteEntity,
  RoleRouteEntity,
  CategoryEntity,
  TagEntity,
  ArticleEntity,
  ArticleTagEntity,
  FavoriteEntity,
  UserFollowEntity,
  CommentEntity,
  CommentLikeEntity,
  NotificationEntity,
  DmConversationEntity,
  DmMessageEntity,
  AnnouncementEntity,
  AnnouncementReadEntity,
  FriendRequestEntity,
  FriendshipEntity,
  DictTypeEntity,
  DictItemEntity,
  SiteSettingEntity,
  OperationLogEntity
];
