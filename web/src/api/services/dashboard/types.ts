import type { EntityId } from '@/types/app/common';

export type DashboardRange = '7d' | '30d';
export type DashboardView = 'all' | 'self';

export interface DashboardQueryParams {
  range?: DashboardRange;
  view?: DashboardView;
  refresh?: boolean;
}

export interface ArticleGroupItem {
  articleCount: number;
  totalViews: number;
  totalFavorites: number;
  category: {
    id: EntityId;
    name: string;
  };
}

export interface TagGroupItem {
  id: EntityId;
  name: string;
  articleCount: number;
}

export interface DashboardDeltaMetric {
  current: number;
  previous: number;
  growthPct: number;
}

export interface DashboardDeltas {
  articles: DashboardDeltaMetric;
  comments: DashboardDeltaMetric;
  follows: DashboardDeltaMetric;
  users: DashboardDeltaMetric | null;
}

export interface ArticleStatusDistItem {
  status: number;
  name: string;
  count: number;
}

export interface DashboardOverview {
  articleCount: number;
  publishedCount: number;
  draftCount: number;
  pendingCount: number;
  rejectedCount: number;
  totalWords: number;
  totalViews: number;
  totalFavorites: number;
  totalComments: number;
  categoryCount: number;
  tagCount: number;
  totalUsers: number;
  newUsers7d: number;
  bannedUsers: number;
  lockedUsers?: number;
  activeAnnouncements: number;
  totalFollows: number;
  newFollows7d: number;
}

export interface DashboardTrendItem {
  date: string;
  articles: number;
  comments: number;
  users: number;
  follows: number;
  dms?: number;
}

export interface HeatmapCell {
  date: string;
  count: number;
}

export interface DashboardHotArticle {
  id: EntityId;
  title: string;
  viewCount: number;
  favoriteCount: number;
  commentCount: number;
  createdAt: string;
}

export interface DashboardRecentComment {
  id: EntityId;
  articleId: EntityId;
  articleTitle: string;
  username: string;
  avatar: string;
  content: string;
  createdAt: string;
}

export interface PendingArticleItem {
  id: EntityId;
  title: string;
  wordCount: number;
  authorName: string;
  authorAvatar: string;
  categoryName: string;
  createdAt: string;
}

export interface TopCreatorItem {
  userId: EntityId;
  username: string;
  avatar: string;
  articleCount: number;
  totalViews: number;
  totalFavorites: number;
  followerCount: number;
}

export interface RoleDistributionItem {
  roleId: EntityId;
  roleCode: string;
  roleName: string;
  count: number;
}

export interface AuditStreamItem {
  id: EntityId;
  operatorName: string;
  module: string;
  action: string;
  description: string;
  status: number;
  durationMs: number;
  createdAt: string;
}

export interface SystemHealthSnapshot {
  dbStatus: 'ok' | 'error';
  dbLatencyMs: number;
  redisStatus: 'ok' | 'error';
  redisLatencyMs: number;
  onlineUsers: number;
  onlineConnections: number;
  uptimeSeconds: number;
  memoryUsedMB: number;
  memoryRssMB: number;
  articleReviewEnabled: boolean;
  checkedAt: string;
}

export interface SuperAdminDashboardData {
  pendingArticles: PendingArticleItem[];
  topCreators: TopCreatorItem[];
  roleDistribution: RoleDistributionItem[];
  dmSummary: {
    totalMessages: number;
    periodMessages: number;
    conversationCount: number;
  };
  auditSummary: {
    total24h: number;
    success24h: number;
    failed24h: number;
    successRate: number;
    avgDurationMs: number;
    recentLogs: AuditStreamItem[];
  };
  systemHealth: SystemHealthSnapshot;
}

export interface CreatorRadarScores {
  output: number;
  reach: number;
  collection: number;
  engagement: number;
  fans: number;
  passRate: number;
}

export interface CreatorActionableArticle {
  id: EntityId;
  title: string;
  status: number;
  reviewRemark: string;
  updatedAt: string;
}

export interface CreatorDashboardData {
  followingCount: number;
  avgViewsPerArticle: number;
  avgFavoritesPerArticle: number;
  avgCommentsPerArticle: number;
  passRatePct: number;
  radarScores: CreatorRadarScores;
  actionableArticles: CreatorActionableArticle[];
}

export interface DashboardStatsResponse {
  scope: DashboardView;
  range: DashboardRange;
  canSwitchView: boolean;
  generatedAt?: string;
  overview: DashboardOverview;
  deltas?: DashboardDeltas;
  articleStatusDist?: ArticleStatusDistItem[];
  trends?: DashboardTrendItem[];
  trends7d?: DashboardTrendItem[];
  heatmap84d?: HeatmapCell[];
  articleGroupInfo: ArticleGroupItem[];
  tagGroupInfo: TagGroupItem[];
  hotArticles?: DashboardHotArticle[];
  recentComments?: DashboardRecentComment[];
  superAdmin: SuperAdminDashboardData | null;
  creator: CreatorDashboardData | null;
  categoryCount: number;
  tagCount: number;
}

export interface GetDashboardStats {
  Request?: DashboardQueryParams;
  Response: DashboardStatsResponse;
}
