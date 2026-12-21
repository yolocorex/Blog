/*
 * @Description: Phase 7 前端站内信状态切片与 /notify 路由单元测试
 */
import { describe, it, expect } from 'vitest';
import notificationReducer, {
  pushIncomingDm,
  pushPublishedAnnouncement,
  resetNotificationState,
  setUnreadSummary
} from '@/store/modules/notification';
import { createBaseRoutes } from '@/router';

describe('Phase 7 Notification Store & Notify Base Route', () => {
  it('updates unread summary, incoming DM, announcement broadcast, and resets cleanly', () => {
    let state = notificationReducer(
      undefined,
      setUnreadSummary({
        totalUnread: 5,
        interactionUnread: 3,
        dmUnread: 2,
        systemUnread: 0,
        byType: { comment: 1, reply: 1, favorite: 1, like: 0, dm: 2, system: 0 }
      })
    );
    expect(state.summary.totalUnread).toBe(5);

    state = notificationReducer(
      state,
      pushIncomingDm({
        id: '1001',
        conversationId: '2001',
        senderId: '3001',
        receiverId: '3002',
        content: '你好！',
        isRead: false,
        createdAt: '2026-12-20T05:20:00Z',
        sender: { id: '3001', username: 'alice', avatar: '' }
      })
    );
    expect(state.latestIncomingDm?.id).toBe('1001');
    expect(state.realtimeVersion).toBe(1);

    state = notificationReducer(
      state,
      pushPublishedAnnouncement({
        id: '9001',
        title: '重要公告',
        summary: '摘要',
        content: '正文',
        level: 'important',
        displayMode: 'both',
        isPinned: true,
        status: 1,
        publishedAt: '2026-12-20T05:20:00Z',
        expiresAt: null,
        publisherId: '1',
        publisherName: 'admin',
        isRead: false,
        createdAt: '2026-12-20T05:20:00Z',
        updatedAt: '2026-12-20T05:20:00Z'
      })
    );
    expect(state.latestAnnouncement?.id).toBe('9001');

    state = notificationReducer(state, resetNotificationState());
    expect(state.summary.totalUnread).toBe(0);
    expect(state.latestIncomingDm).toBeNull();
  });

  it('registers /notify in client base routes', () => {
    const clientChildren = createBaseRoutes()[0]?.children || [];
    expect(clientChildren.some((r) => r.path === 'notify')).toBe(true);
  });
});
