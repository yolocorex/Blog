import { describe, expect, it } from 'vitest';
import type { DmConversationItem, DmMessageItem } from '@/api/services/dm';
import {
  appendOrReplaceMessage,
  prependUniqueMessages,
  upsertConversationPreview
} from '@/pages/client/Notify/dmUtils';

const makeMsg = (id: string, content: string): DmMessageItem => ({
  id,
  conversationId: '100',
  senderId: '1',
  receiverId: '2',
  content,
  isRead: false,
  createdAt: '2026-12-20T08:00:00.000Z',
  sender: { id: '1', username: 'Alice', avatar: '' }
});

describe('dmUtils (cursor prepend, optimistic replace & in-place conversation sort)', () => {
  it('prepends older cursor messages without duplicates or overwriting newer messages', () => {
    const current = [makeMsg('20', 'msg-20'), makeMsg('21', 'msg-21')];
    const older = [makeMsg('18', 'msg-18'), makeMsg('19', 'msg-19'), makeMsg('20', 'dup-20')];
    const merged = prependUniqueMessages(older, current);
    expect(merged.map((m) => m.id)).toEqual(['18', '19', '20', '21']);
  });

  it('replaces optimistic temp message with persisted server message cleanly', () => {
    const current = [makeMsg('temp-1', 'hello')];
    const saved = makeMsg('999', 'hello');
    const next = appendOrReplaceMessage(current, saved, 'temp-1');
    expect(next).toHaveLength(1);
    expect(next[0]?.id).toBe('999');
  });

  it('updates conversation preview, increments unread, and moves active conversation to top', () => {
    const list: DmConversationItem[] = [
      {
        id: '10',
        peerUser: { id: '2', username: 'Bob', avatar: '' },
        lastMessagePreview: 'old-1',
        lastMessageAt: '2026-12-20T07:00:00.000Z',
        unreadCount: 0
      },
      {
        id: '20',
        peerUser: { id: '3', username: 'Carol', avatar: '' },
        lastMessagePreview: 'old-2',
        lastMessageAt: '2026-12-20T06:00:00.000Z',
        unreadCount: 1
      }
    ];

    const updated = upsertConversationPreview(list, {
      conversationId: '20',
      preview: 'new incoming message',
      lastMessageAt: '2026-12-20T08:30:00.000Z',
      incrementUnread: true
    });

    expect(updated[0]?.id).toBe('20');
    expect(updated[0]?.unreadCount).toBe(2);
    expect(updated[0]?.lastMessagePreview).toBe('new incoming message');
  });
});
