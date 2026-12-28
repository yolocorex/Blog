/**
 * @fileoverview 站内全量 API 目录聚合索引（SSOT）
 */
import type { ApiCatalogEntry } from './api-catalog.types';
import { contentCatalog } from './content.catalog';
import { rbacAndGovernanceCatalog } from './rbac-governance.catalog';
import { socialCatalog } from './social.catalog';
import { systemAndAuthCatalog } from './system-auth.catalog';

export const apiCatalog: readonly ApiCatalogEntry[] = [
  ...systemAndAuthCatalog,
  ...contentCatalog,
  ...rbacAndGovernanceCatalog,
  ...socialCatalog
];

export * from './api-catalog.types';
