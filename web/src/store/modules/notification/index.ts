/*
 * @Description: 站内信未读汇总、实时私聊、已读回执与全站公告广播 Redux 状态模块
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { UnreadSummary } from '@/api/services/notification';
import type { DmMessageItem } from '@/api/services/dm';
import type { AnnouncementItem } from '@/api/services/announcement';
import type { EntityId } from '@/types/app/common';

export interface DmReadReceipt {
  conversationId: EntityId;
  readerId: EntityId;
  readAt: string;
}

export interface NotificationStoreState {
  summary: UnreadSummary;
  wsConnected: boolean;
  latestIncomingDm: DmMessageItem | null;
  latestDmReadReceipt: DmReadReceipt | null;
  latestAnnouncement: AnnouncementItem | null;
  realtimeVersion: number;
}

const EMPTY_SUMMARY: UnreadSummary = {
  totalUnread: 0,
  interactionUnread: 0,
  dmUnread: 0,
  systemUnread: 0,
  announcementUnread: 0,
  byType: {
    comment: 0,
    reply: 0,
    favorite: 0,
    like: 0,
    dm: 0,
    system: 0
  }
};

const initialState: NotificationStoreState = {
  summary: EMPTY_SUMMARY,
  wsConnected: false,
  latestIncomingDm: null,
  latestDmReadReceipt: null,
  latestAnnouncement: null,
  realtimeVersion: 0
};

const notificationSlice = createSlice({
  name: 'notification',
  initialState,
  reducers: {
    setUnreadSummary(state, action: PayloadAction<UnreadSummary>) {
      state.summary = {
        ...EMPTY_SUMMARY,
        ...action.payload,
        byType: { ...EMPTY_SUMMARY.byType, ...(action.payload.byType || {}) }
      };
    },
    setWsConnected(state, action: PayloadAction<boolean>) {
      state.wsConnected = action.payload;
    },
    pushIncomingDm(state, action: PayloadAction<DmMessageItem>) {
      state.latestIncomingDm = action.payload;
      state.realtimeVersion += 1;
    },
    pushDmReadReceipt(state, action: PayloadAction<DmReadReceipt>) {
      state.latestDmReadReceipt = action.payload;
    },
    pushPublishedAnnouncement(state, action: PayloadAction<AnnouncementItem>) {
      state.latestAnnouncement = action.payload;
      state.realtimeVersion += 1;
    },
    bumpRealtimeVersion(state) {
      state.realtimeVersion += 1;
    },
    resetNotificationState() {
      return initialState;
    }
  }
});

export const {
  setUnreadSummary,
  setWsConnected,
  pushIncomingDm,
  pushDmReadReceipt,
  pushPublishedAnnouncement,
  bumpRealtimeVersion,
  resetNotificationState
} = notificationSlice.actions;

export default notificationSlice.reducer;
