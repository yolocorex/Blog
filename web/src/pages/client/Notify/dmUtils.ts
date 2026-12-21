/*
 * @Description: 私聊消息去重合并与会话原地排序纯函数工具（高并发下零全量刷新、零重复气泡）
 */
import type { DmConversationItem, DmMessageItem } from '@/api/services/dm';
import type { EntityId } from '@/types/app/common';

/**
 * 向上拼接历史消息并按消息 ID 严格去重，保证游标翻页不重复、不覆盖最新消息
 */
export function prependUniqueMessages(
  older: DmMessageItem[],
  current: DmMessageItem[]
): DmMessageItem[] {
  const existingIds = new Set(current.map((m) => String(m.id)));
  const uniqueOlder = older.filter((m) => !existingIds.has(String(m.id)));
  return [...uniqueOlder, ...current];
}

/**
 * 尾部追加新消息（支持用服务端真实消息替换本地乐观消息 tempId）
 */
export function appendOrReplaceMessage(
  current: DmMessageItem[],
  incoming: DmMessageItem,
  replaceTempId?: EntityId
): DmMessageItem[] {
  if (replaceTempId) {
    const replaced = current.map((m) => (String(m.id) === String(replaceTempId) ? incoming : m));
    if (replaced.some((m) => String(m.id) === String(incoming.id))) {
      return replaced;
    }
  }
  if (current.some((m) => String(m.id) === String(incoming.id))) {
    return current;
  }
  return [...current, incoming];
}

/**
 * 原地更新会话列表预览与未读计数并置顶最近活跃会话（免去每次收发消息全量请求会话列表）
 */
export function upsertConversationPreview(
  conversations: DmConversationItem[],
  payload: {
    conversationId: EntityId;
    preview: string;
    lastMessageAt: string;
    incrementUnread?: boolean;
    resetUnread?: boolean;
  }
): DmConversationItem[] {
  const targetId = String(payload.conversationId);
  const idx = conversations.findIndex((c) => String(c.id) === targetId);
  if (idx === -1) return conversations;

  const target = conversations[idx]!;
  const nextUnread = payload.resetUnread
    ? 0
    : payload.incrementUnread
      ? Number(target.unreadCount || 0) + 1
      : target.unreadCount;

  const updated: DmConversationItem = {
    ...target,
    lastMessagePreview: payload.preview.slice(0, 120),
    lastMessageAt: payload.lastMessageAt,
    unreadCount: nextUnread
  };

  return [updated, ...conversations.filter((_, i) => i !== idx)];
}
