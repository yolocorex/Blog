export type ComponentMap = {
  Directory?: JSX.Element;
  ArticleExplorer: (name: string) => JSX.Element;
  Notify: JSX.Element;
  LifeNotes: JSX.Element;
  Profile: JSX.Element;
  Favorites: JSX.Element;
  Follows: JSX.Element;
  Dashboard: JSX.Element;
  Articles: JSX.Element;
  ArticleReviews: JSX.Element;
  Users: JSX.Element;
  Tags: JSX.Element;
  Categories: JSX.Element;
  OperationLogs: JSX.Element;
  Roles: JSX.Element;
  Routes: JSX.Element;
  Dictionaries: JSX.Element;
  ApiDocs: JSX.Element;
  Comments: JSX.Element;
  Announcements: JSX.Element;
  SiteSettings: JSX.Element;
};

/** 实体雪花 ID 统一使用 string，避免 64-bit BIGINT 超出 JS Number 53-bit 安全精度 */
export type EntityId = string;

export interface RouteItem {
  id: EntityId;
  path: string;
  name: string;
  component: keyof ComponentMap | 'Directory';
  permissionCode?: string | null;
  categoryId?: EntityId | null;
  nodeType?: 'directory' | 'menu' | 'page' | 'button';
  parentId?: EntityId | null;
  sortOrder?: number;
  isEnabled?: boolean;
  isBuiltin?: boolean;
  meta: {
    icon?: string;
    type: 'category' | 'header' | 'normal' | 'admin';
    title: string;
    categoryId?: EntityId;
  };
  children?: RouteItem[];
}

export interface tagItem {
  id: EntityId;
  name: string;
  createdAt: string;
}

export interface ArticleSearchParams {
  keyword?: string; // 文章关键字搜索
  tagId?: EntityId; // 文章标签雪花 ID
  categoryId?: EntityId; // 文章分类雪花 ID
  sort?: 'new' | 'hot'; // 排序方式
  lastId?: EntityId; // 游标分页最后一条文章 ID
  lastSortValue?: number | string; // 游标分页最后一条排序值
  limit?: number; // 本次请求获取的文章数量
}

export interface ArticleSearchResult {
  list: {
    id: EntityId; // 文章 ID
    title: string; // 文章标题
    summary: string; // 文章摘要
    coverImage: string; // 文章封面图片 URL
    viewCount: number; // 文章浏览量
    favoriteCount: number; // 文章收藏量
    status?: number; // 文章状态（0 草稿 / 1 已发布 / 2 归档）
    isTop?: boolean; // 是否置顶
    wordCount?: number; // 正文字数
    publishedAt?: string | null; // 首次发布时间
    tags: { id: EntityId; name: string }[]; // 文章标签列表
    category: { id: EntityId; name: string }; // 文章分类
    user: { id: EntityId; username: string }; // 文章作者信息
    createdAt: string; // 文章发布时间
  }[];
  nextCursor: {
    lastId: EntityId; // 下一次游标分页最后一条文章 ID
    lastSortValue: number | string; // 下一次游标分页最后一条排序值
  } | null;
  hasMore: boolean; // 是否有更多文章可供加载
}

export interface ProtectedArticleContent {
  v: number;
  alg: string;
  iv: string;
  nonce: string;
  ts: number;
  cipher: string;
}

export interface ViewArticleDetailResult {
  id: EntityId; // 文章 ID
  userId: EntityId; // 作者 ID
  categoryId: EntityId; // 分类 ID
  title: string; // 文章标题
  summary?: string; // 文章摘要
  content: string; // 文章内容（前台详情经内存解密后填充，后台编辑源接口直出）
  contentProtected?: ProtectedArticleContent; // 前台阅读接口下发的 AES-256-GCM 密文信封
  viewCount: number; // 文章浏览量
  favoriteCount: number; // 文章收藏量
  commentCount: number; // 文章评论量
  status?: number; // 文章状态
  isTop?: boolean; // 是否置顶
  wordCount?: number; // 字数统计
  publishedAt?: string | null; // 发布时间
  createdAt: string; // 创建时间
  tags: {
    id: EntityId; // 文章标签 ID
    name: string; // 文章标签名
  }[];
  category: {
    id: EntityId; // 文章分类 ID
    name: string; // 文章分类名
  };
  user: {
    id: EntityId; // 文章作者 ID
    username: string; // 文章作者名称
    avatar: string;
  };
  favorites: { id: EntityId }[]; // 当前用户收藏记录
}
