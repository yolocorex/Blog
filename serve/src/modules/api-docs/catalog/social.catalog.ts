/**
 * @fileoverview 社交互动域（评论交流、站内通知、一对一私聊与系统公告）API 目录分片
 */
import type { ApiCatalogEntry } from './api-catalog.types';

export const socialCatalog: readonly ApiCatalogEntry[] = [
  {
    id: 'comment-article-list',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'GET',
    path: '/articles/:articleId/comments',
    summary: '分页获取文章一级评论（含前 2 条子评预览）',
    description: '支持按最热/最新排序，置顶评论优先展示；已登录用户返回 likedByMe 状态。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'articleId', type: 'string', required: true, description: '文章雪花 ID' },
      { in: 'query', name: 'sort', type: 'string', required: false, description: 'hot | latest' },
      { in: 'query', name: 'pageNum', type: 'number', required: false, description: '页码' },
      { in: 'query', name: 'pageSize', type: 'number', required: false, description: '每页条数' }
    ],
    responseExample: { list: [], total: 0, articleCommentCount: 0 },
    errorCodes: ['40000', '40400']
  },
  {
    id: 'comment-replies-list',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'GET',
    path: '/comments/:id/replies',
    summary: '分页获取某一级评论下的二级子评论',
    description: '支持子评论展开/收起与过多时分页加载。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '一级评论雪花 ID' },
      { in: 'query', name: 'pageNum', type: 'number', required: false, description: '页码' },
      { in: 'query', name: 'pageSize', type: 'number', required: false, description: '每页条数' }
    ],
    responseExample: { list: [], total: 0, pageNum: 1, pageSize: 10 },
    errorCodes: ['40000', '40400']
  },
  {
    id: 'comment-create',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'POST',
    path: '/articles/:articleId/comments',
    summary: '发表评论或回复评论',
    description: '支持一级评论与二级回复（@目标用户），自动触发站内通知与实时推送。',
    authLevel: 'auth',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'articleId', type: 'string', required: true, description: '文章雪花 ID' },
      {
        in: 'body',
        name: 'content',
        type: 'string',
        required: true,
        description: '评论内容（1~500 字）'
      },
      {
        in: 'body',
        name: 'rootCommentId',
        type: 'string',
        required: false,
        description: '所属一级评论 ID'
      }
    ],
    responseExample: { id: '1', content: '写得很好！' },
    errorCodes: ['40000', '40100', '40300', '40400', '42900']
  },
  {
    id: 'comment-like',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'POST',
    path: '/comments/:id/like',
    summary: '点赞评论（幂等）',
    description: '事务原子累加点赞数并通知评论作者。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '评论雪花 ID' }
    ],
    responseExample: { commentId: '1', likedByMe: true, likeCount: 1 },
    errorCodes: ['40000', '40100', '40400']
  },
  {
    id: 'comment-pin',
    module: 'comment',
    moduleLabel: '评论交流',
    method: 'PATCH',
    path: '/comments/:id/pin',
    summary: '置顶/取消置顶一级评论',
    description: '仅文章作者或管理员可操作；单篇文章互斥仅保留 1 条置顶。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '一级评论 ID' },
      { in: 'body', name: 'isTop', type: 'boolean', required: true, description: '是否置顶' }
    ],
    responseExample: { commentId: '1', isTop: true },
    errorCodes: ['40000', '40100', '40300', '40400', '42200']
  },
  {
    id: 'notification-list',
    module: 'notification',
    moduleLabel: '站内信',
    method: 'GET',
    path: '/notifications',
    summary: '分页获取站内通知列表',
    description: '支持按分类（interaction/comment/like/favorite/system）与已读状态筛选。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      { in: 'query', name: 'category', type: 'string', required: false, description: '通知分类' },
      {
        in: 'query',
        name: 'isRead',
        type: 'number',
        required: false,
        description: '0 未读 / 1 已读'
      }
    ],
    responseExample: { list: [], total: 0 },
    errorCodes: ['40100']
  },
  {
    id: 'notification-unread-summary',
    module: 'notification',
    moduleLabel: '站内信',
    method: 'GET',
    path: '/notifications/unread-summary',
    summary: '获取当前用户未读消息汇总',
    description: '返回总未读数、互动通知未读、私聊未读与系统通知未读。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { totalUnread: 0, interactionUnread: 0, dmUnread: 0, systemUnread: 0 },
    errorCodes: ['40100']
  },
  {
    id: 'dm-conversation-list',
    module: 'dm',
    moduleLabel: '用户私聊',
    method: 'GET',
    path: '/dm/conversations',
    summary: '获取当前用户的私聊会话列表',
    description: '按最后消息时间倒序返回会话与未读数。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: [],
    errorCodes: ['40100']
  },
  {
    id: 'dm-message-send',
    module: 'dm',
    moduleLabel: '用户私聊',
    method: 'POST',
    path: '/dm/conversations/:id/messages',
    summary: '发送一对一私聊消息',
    description: '实时推送给在线对方并累加未读计数。',
    authLevel: 'auth',
    rateLimited: true,
    auditLogged: false,
    params: [
      { in: 'path', name: 'id', type: 'string', required: true, description: '会话雪花 ID' },
      { in: 'body', name: 'content', type: 'string', required: true, description: '私聊内容' }
    ],
    responseExample: { id: '1', content: '你好！' },
    errorCodes: ['40000', '40100', '40300', '42900']
  },
  {
    id: 'announcement-active',
    module: 'announcement',
    moduleLabel: '系统公告',
    method: 'GET',
    path: '/announcements/active',
    summary: '获取前台生效中的横幅公告与未读弹窗公告',
    description: '公开可访问，登录用户自动结合 announcement_reads 过滤已读弹窗。',
    authLevel: 'public',
    rateLimited: false,
    auditLogged: false,
    params: [],
    responseExample: { banners: [], modals: [] },
    errorCodes: []
  },
  {
    id: 'announcement-admin-create',
    module: 'announcement',
    moduleLabel: '系统公告',
    method: 'POST',
    path: '/admin/announcements',
    summary: '后台新建系统公告（仅超管）',
    description: '支持草稿或立即发布，发布后全站 WebSocket 实时广播。',
    authLevel: 'super_admin',
    rateLimited: false,
    auditLogged: true,
    params: [
      { in: 'body', name: 'title', type: 'string', required: true, description: '公告标题' },
      { in: 'body', name: 'content', type: 'string', required: true, description: '公告正文' },
      {
        in: 'body',
        name: 'level',
        type: 'string',
        required: false,
        description: 'info/warning/important'
      },
      {
        in: 'body',
        name: 'displayMode',
        type: 'string',
        required: false,
        description: 'banner/modal/both'
      }
    ],
    responseExample: { id: '1', title: '系统维护公告' },
    errorCodes: ['40000', '40100', '40300']
  },
  {
    id: 'friends-list',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'GET',
    path: '/friends',
    summary: '分页获取我的好友列表',
    description: '支持按备注名或对方用户名模糊搜索，并返回待处理申请数 pendingReceivedCount。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'pageNum',
        type: 'number',
        required: false,
        description: '页码',
        example: 1
      },
      {
        in: 'query',
        name: 'pageSize',
        type: 'number',
        required: false,
        description: '每页条数',
        example: 12
      },
      {
        in: 'query',
        name: 'keyword',
        type: 'string',
        required: false,
        description: '按用户名或备注搜索',
        example: ''
      }
    ],
    responseExample: { list: [], total: 0, pendingReceivedCount: 0, pageNum: 1, pageSize: 12 },
    errorCodes: ['40100']
  },
  {
    id: 'friends-search-users',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'GET',
    path: '/friends/users/search',
    summary: '搜索站内可添加用户',
    description:
      '支持用户名模糊匹配或完整邮箱精确匹配（防私密邮箱枚举），并一次批量回填好友关系态（none / pending_sent / pending_received / friend）。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'keyword',
        type: 'string',
        required: false,
        description: '用户名关键词或完整邮箱地址',
        example: 'yolo'
      },
      {
        in: 'query',
        name: 'limit',
        type: 'number',
        required: false,
        description: '返回上限 (1~20)',
        example: 12
      }
    ],
    responseExample: [
      {
        id: '2',
        username: 'alice',
        avatar: '',
        bio: '',
        relationStatus: 'none',
        pendingRequestId: null
      }
    ],
    errorCodes: ['40100']
  },
  {
    id: 'friends-relation',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'GET',
    path: '/friends/relations/:userId',
    summary: '查询与指定用户的好友关系状态',
    description:
      '返回 self / friend / pending_sent / pending_received / none 及 pendingRequestId。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'userId',
        type: 'string',
        required: true,
        description: '目标用户雪花 ID',
        example: '2'
      }
    ],
    responseExample: { userId: '2', status: 'none', pendingRequestId: null },
    errorCodes: ['40000', '40100']
  },
  {
    id: 'friends-requests-list',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'GET',
    path: '/friends/requests',
    summary: '分页获取好友申请列表',
    description: '支持切换收到的（received）与发出的（sent）申请箱及状态筛选。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'query',
        name: 'box',
        type: 'string',
        required: false,
        description: 'received 或 sent',
        example: 'received'
      },
      {
        in: 'query',
        name: 'status',
        type: 'number',
        required: false,
        description: '0待处理/1已同意/2已拒绝/3已撤回',
        example: 0
      }
    ],
    responseExample: {
      box: 'received',
      list: [],
      total: 0,
      pendingReceivedCount: 0,
      pageNum: 1,
      pageSize: 12
    },
    errorCodes: ['40100']
  },
  {
    id: 'friends-requests-send',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'POST',
    path: '/friends/requests',
    summary: '发起好友申请',
    description: '支持双向 pending 自动撮合建立好友；触发 Redis Lua 防骚扰限流。',
    authLevel: 'auth',
    rateLimited: true,
    auditLogged: false,
    params: [
      {
        in: 'body',
        name: 'targetUserId',
        type: 'string',
        required: true,
        description: '目标用户雪花 ID',
        example: '2'
      },
      {
        in: 'body',
        name: 'message',
        type: 'string',
        required: false,
        description: '验证附言（最多 200 字）',
        example: '你好，交个朋友吧'
      }
    ],
    responseExample: { id: '123456', status: 0, autoAccepted: false },
    errorCodes: ['40000', '40100', '40400', '40900', '42200', '42900']
  },
  {
    id: 'friends-requests-accept',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'POST',
    path: '/friends/requests/:id/accept',
    summary: '同意好友申请',
    description: '仅接收方可操作，短事务行锁更新并幂等写入规范对 friendships 表。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'id',
        type: 'string',
        required: true,
        description: '申请记录雪花 ID',
        example: '123456'
      }
    ],
    responseExample: { requestId: '123456', friendUserId: '2', status: 1 },
    errorCodes: ['40000', '40100', '40300', '40400', '42200']
  },
  {
    id: 'friends-requests-reject',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'POST',
    path: '/friends/requests/:id/reject',
    summary: '拒绝好友申请',
    description: '仅接收方可操作。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'id',
        type: 'string',
        required: true,
        description: '申请记录雪花 ID',
        example: '123456'
      }
    ],
    responseExample: { requestId: '123456', status: 2 },
    errorCodes: ['40000', '40100', '40300', '40400', '42200']
  },
  {
    id: 'friends-requests-cancel',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'DELETE',
    path: '/friends/requests/:id',
    summary: '撤回好友申请',
    description: '仅申请人本人可撤回待处理申请。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'id',
        type: 'string',
        required: true,
        description: '申请记录雪花 ID',
        example: '123456'
      }
    ],
    responseExample: { requestId: '123456', status: 3 },
    errorCodes: ['40000', '40100', '40300', '40400', '42200']
  },
  {
    id: 'friends-remark-update',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'PATCH',
    path: '/friends/:friendUserId/remark',
    summary: '修改好友备注名',
    description: '双向备注互不覆盖，最多 32 个字符。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'friendUserId',
        type: 'string',
        required: true,
        description: '好友用户雪花 ID',
        example: '2'
      },
      {
        in: 'body',
        name: 'remark',
        type: 'string',
        required: true,
        description: '备注名（可空字符串清空）',
        example: '老同学'
      }
    ],
    responseExample: { friendUserId: '2', remark: '老同学' },
    errorCodes: ['40000', '40100', '40400']
  },
  {
    id: 'friends-remove',
    module: 'friend',
    moduleLabel: '好友社交',
    method: 'DELETE',
    path: '/friends/:friendUserId',
    summary: '解除好友关系',
    description: '删除好友关系记录；既有私聊记录完整保留，且非好友仍可自由私信。',
    authLevel: 'auth',
    rateLimited: false,
    auditLogged: false,
    params: [
      {
        in: 'path',
        name: 'friendUserId',
        type: 'string',
        required: true,
        description: '好友用户雪花 ID',
        example: '2'
      }
    ],
    responseExample: { friendUserId: '2', removed: true },
    errorCodes: ['40000', '40100', '40400']
  }
];
