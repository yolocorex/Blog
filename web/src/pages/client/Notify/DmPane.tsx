/*
 * @Description: 高性能一对一实时私聊工作区（发起新私聊搜索 + 本地筛选 + 雪花游标向上翻页保持滚动锚点 + 乐观发送重发 + 实时已读回执）
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Spin,
  Tag,
  Tooltip,
  message
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  SendOutlined,
  UserAddOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/api';
import type { DmConversationItem, DmMessageItem, DmPeerUser } from '@/api/services/dm';
import type { FriendRelationStatus } from '@/api/services/friend/types';
import { invalidateUserCardCache } from '@/components/UserProfilePopover';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setUnreadSummary } from '@/store/modules/notification';
import { useResponsive } from '@/hooks/useResponsive';
import {
  appendOrReplaceMessage,
  prependUniqueMessages,
  upsertConversationPreview
} from './dmUtils';
import styles from './index.module.scss';

interface DmPaneProps {
  peerIdParam: string | null;
  onConsumePeerParam: () => void;
}

const DM_PAGE_SIZE = 20;

const DmPane = ({ peerIdParam, onConsumePeerParam }: DmPaneProps) => {
  const dispatch = useAppDispatch();
  const { isMobile } = useResponsive();
  const { userId, username, avatar } = useAppSelector((state) => state.userInfo);
  const { latestIncomingDm, latestDmReadReceipt } = useAppSelector((state) => state.notification);

  const [conversations, setConversations] = useState<DmConversationItem[]>([]);
  const [convFilter, setConvFilter] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<DmMessageItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBeforeId, setNextBeforeId] = useState<string | null>(null);
  const [dmLoading, setDmLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [dmInput, setDmInput] = useState('');

  // 发起新私聊弹窗
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearchKw, setUserSearchKw] = useState('');
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [searchedUsers, setSearchedUsers] = useState<DmPeerUser[]>([]);

  const listWrapRef = useRef<HTMLDivElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      chatBottomRef.current?.scrollIntoView({ behavior });
    });
  }, []);

  const loadConversations = useCallback(async () => {
    const res = await api.dmApi.getDmConversations();
    const list = res.data || [];
    setConversations(list);
    return list;
  }, []);

  const loadInitialMessages = useCallback(
    async (convId: string) => {
      setDmLoading(true);
      try {
        const res = await api.dmApi.getDmMessages(convId, { pageNum: 1, pageSize: DM_PAGE_SIZE });
        const list = res.data.list || [];
        setDmMessages(list);
        setHasMore(Boolean(res.data.hasMore));
        setNextBeforeId(res.data.nextBeforeId ? String(res.data.nextBeforeId) : null);
        setConversations((prev) =>
          prev.map((c) => (String(c.id) === String(convId) ? { ...c, unreadCount: 0 } : c))
        );
        scrollToBottom('auto');
        const summaryRes = await api.notificationApi.getUnreadSummary();
        if (summaryRes.data) dispatch(setUnreadSummary(summaryRes.data));
      } finally {
        setDmLoading(false);
      }
    },
    [dispatch, scrollToBottom]
  );

  // 向上游标加载更早消息，并在渲染后按 scrollHeight 差值锁定滚动锚点
  const loadOlderMessages = useCallback(async () => {
    if (!activeConvId || !nextBeforeId || loadingOlder) return;
    const container = listWrapRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;
    const prevScrollTop = container?.scrollTop || 0;

    setLoadingOlder(true);
    try {
      const res = await api.dmApi.getDmMessages(activeConvId, {
        beforeId: nextBeforeId,
        pageSize: DM_PAGE_SIZE
      });
      const older = res.data.list || [];
      setDmMessages((prev) => prependUniqueMessages(older, prev));
      setHasMore(Boolean(res.data.hasMore));
      setNextBeforeId(res.data.nextBeforeId ? String(res.data.nextBeforeId) : null);

      requestAnimationFrame(() => {
        if (container) {
          const delta = container.scrollHeight - prevScrollHeight;
          container.scrollTop = prevScrollTop + delta;
        }
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [activeConvId, nextBeforeId, loadingOlder]);

  // 初始化拉取会话并响应 peerId 深链直达
  useEffect(() => {
    let active = true;
    void (async () => {
      const list = await loadConversations();
      if (!active) return;

      if (peerIdParam && String(peerIdParam) !== String(userId)) {
        const created = await api.dmApi.createOrGetDmConversation(peerIdParam);
        if (!active) return;
        await loadConversations();
        setActiveConvId(String(created.data.id));
        await loadInitialMessages(String(created.data.id));
        onConsumePeerParam();
      } else if (!activeConvId && list[0] && !isMobile) {
        setActiveConvId(String(list[0].id));
        await loadInitialMessages(String(list[0].id));
      }
    })();
    return () => {
      active = false;
    };
  }, [peerIdParam]); // eslint-disable-line react-hooks/exhaustive-deps

  // 收到实时私聊推送：原地增量更新会话与当前聊天窗，零全量刷新
  useEffect(() => {
    if (!latestIncomingDm) return;
    const incomingConvId = String(latestIncomingDm.conversationId);
    const isCurrentOpen = Boolean(activeConvId && String(activeConvId) === incomingConvId);

    setConversations((prev) => {
      const exists = prev.some((c) => String(c.id) === incomingConvId);
      if (!exists) {
        void loadConversations();
        return prev;
      }
      return upsertConversationPreview(prev, {
        conversationId: incomingConvId,
        preview: latestIncomingDm.content,
        lastMessageAt: latestIncomingDm.createdAt,
        incrementUnread: !isCurrentOpen,
        resetUnread: isCurrentOpen
      });
    });

    if (isCurrentOpen) {
      setDmMessages((prev) => appendOrReplaceMessage(prev, latestIncomingDm));
      scrollToBottom('smooth');
    }
  }, [latestIncomingDm]); // eslint-disable-line react-hooks/exhaustive-deps

  // 收到对方已读回执：实时将自己发出的未读气泡标记为「已读」
  useEffect(() => {
    if (!latestDmReadReceipt || !activeConvId) return;
    if (String(latestDmReadReceipt.conversationId) !== String(activeConvId)) return;
    setDmMessages((prev) =>
      prev.map((m) =>
        String(m.senderId) === String(userId) && !m.isRead
          ? { ...m, isRead: true, readAt: latestDmReadReceipt.readAt }
          : m
      )
    );
  }, [latestDmReadReceipt, activeConvId, userId]);

  // 发起新私聊：防抖搜索用户
  useEffect(() => {
    if (!newChatOpen) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setUserSearchLoading(true);
      void api.dmApi
        .searchDmUsers(userSearchKw, 12)
        .then((res) => {
          if (!cancelled) setSearchedUsers(res.data || []);
        })
        .finally(() => {
          if (!cancelled) setUserSearchLoading(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [newChatOpen, userSearchKw]);

  const handleStartChatWithUser = async (peer: DmPeerUser) => {
    const res = await api.dmApi.createOrGetDmConversation(peer.id);
    const conv = res.data;
    setNewChatOpen(false);
    setUserSearchKw('');
    setConversations((prev) => [conv, ...prev.filter((c) => String(c.id) !== String(conv.id))]);
    setActiveConvId(String(conv.id));
    await loadInitialMessages(String(conv.id));
  };

  // 乐观发送（立即上屏，失败可一键重发）
  const dispatchSendMessage = async (content: string, retryTempId?: string) => {
    if (!activeConvId) return;
    const conv = conversations.find((c) => String(c.id) === String(activeConvId));
    const tempId = retryTempId || `temp-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const nowIso = new Date().toISOString();

    const optimisticMsg: DmMessageItem = {
      id: tempId,
      conversationId: activeConvId,
      senderId: String(userId || ''),
      receiverId: String(conv?.peerUser.id || ''),
      content,
      isRead: false,
      createdAt: nowIso,
      sender: { id: String(userId || ''), username: username || '我', avatar: avatar || '' },
      localStatus: 'sending'
    };

    if (retryTempId) {
      setDmMessages((prev) => prev.map((m) => (String(m.id) === retryTempId ? optimisticMsg : m)));
    } else {
      setDmMessages((prev) => [...prev, optimisticMsg]);
      scrollToBottom('smooth');
    }

    try {
      const res = await api.dmApi.sendDmMessage(activeConvId, content);
      const saved = res.data;
      setDmMessages((prev) => appendOrReplaceMessage(prev, saved, tempId));
      setConversations((prev) =>
        upsertConversationPreview(prev, {
          conversationId: activeConvId,
          preview: saved.content,
          lastMessageAt: saved.createdAt,
          resetUnread: true
        })
      );
    } catch {
      setDmMessages((prev) =>
        prev.map((m) => (String(m.id) === tempId ? { ...m, localStatus: 'failed' } : m))
      );
      message.error('消息发送失败，可点击重发');
    }
  };

  const handleSendClick = () => {
    const trimmed = dmInput.trim();
    if (!trimmed || !activeConvId) return;
    setDmInput('');
    void dispatchSendMessage(trimmed);
  };

  const handleDeleteConversation = async (convId: string) => {
    const res = await api.dmApi.deleteDmConversation(convId);
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    setConversations((prev) => prev.filter((c) => String(c.id) !== String(convId)));
    if (String(activeConvId) === String(convId)) {
      setActiveConvId(null);
      setDmMessages([]);
    }
    message.success('已删除该私聊会话');
  };

  const handleDeleteMessage = async (msgId: string) => {
    const res = await api.dmApi.deleteDmMessage(msgId);
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    setDmMessages((prev) => prev.filter((m) => String(m.id) !== String(msgId)));
    message.success('已删除该条消息');
  };

  const filteredConversations = useMemo(() => {
    const kw = convFilter.trim().toLowerCase();
    if (!kw) return conversations;
    return conversations.filter(
      (c) =>
        c.peerUser.username.toLowerCase().includes(kw) ||
        c.lastMessagePreview.toLowerCase().includes(kw)
    );
  }, [conversations, convFilter]);

  const activeConv = conversations.find((c) => String(c.id) === String(activeConvId)) || null;

  return (
    <div className={styles.dmShell}>
      {(!isMobile || !activeConvId) && (
        <div className={styles.dmConvPane}>
          <div
            className={styles.dmConvHeader}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8
            }}
          >
            <span>私聊会话（{conversations.length}）</span>
            <Button
              type="primary"
              size="small"
              shape="round"
              icon={<PlusOutlined />}
              onClick={() => setNewChatOpen(true)}
            >
              发起私聊
            </Button>
          </div>

          <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--yolo-border-color)' }}>
            <Input
              size="small"
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--yolo-text-secondary)' }} />}
              placeholder="筛选联系人或消息..."
              value={convFilter}
              onChange={(e) => setConvFilter(e.target.value)}
            />
          </div>

          {filteredConversations.length === 0 ? (
            <div className={styles.emptyCenter}>
              <Empty
                description={
                  conversations.length === 0
                    ? '暂无私聊，点击右上角「发起私聊」'
                    : '未匹配到相关会话'
                }
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          ) : (
            filteredConversations.map((conv) => (
              <div
                key={conv.id}
                className={`${styles.dmConvItem}${String(conv.id) === String(activeConvId) ? ` ${styles.dmConvActive}` : ''}`}
                onClick={() => {
                  setActiveConvId(String(conv.id));
                  void loadInitialMessages(String(conv.id));
                }}
              >
                <Badge count={conv.unreadCount} size="small">
                  <Avatar
                    size={38}
                    src={conv.peerUser.avatar || undefined}
                    icon={<UserOutlined />}
                  />
                </Badge>
                <div className={styles.dmConvMeta}>
                  <div className={styles.dmConvTop}>
                    <span className={styles.dmConvName}>{conv.peerUser.username}</span>
                    <span className={styles.dmConvTime}>
                      {dayjs(conv.lastMessageAt).format('MM-DD HH:mm')}
                    </span>
                  </div>
                  <div className={styles.dmConvPreview}>
                    {conv.lastMessagePreview || '点击开始对话...'}
                  </div>
                </div>
                <Popconfirm
                  title="删除该会话？"
                  description="仅清除你本人的聊天记录，不影响对方"
                  okText="删除"
                  cancelText="取消"
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    void handleDeleteConversation(String(conv.id));
                  }}
                  onCancel={(e) => e?.stopPropagation()}
                >
                  <Button
                    type="text"
                    size="small"
                    danger
                    className={styles.deleteBtn}
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Popconfirm>
              </div>
            ))
          )}
        </div>
      )}

      {(!isMobile || activeConvId) && (
        <div className={styles.dmChatPane}>
          {activeConv ? (
            <>
              <div className={styles.dmChatHeader}>
                {isMobile && (
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowLeftOutlined />}
                    onClick={() => setActiveConvId(null)}
                  />
                )}
                <Avatar
                  size={30}
                  src={activeConv.peerUser.avatar || undefined}
                  icon={<UserOutlined />}
                />
                <span>{activeConv.peerUser.username}</span>
                <DmFriendBadge peerUserId={String(activeConv.peerUser.id)} />
              </div>

              <div className={styles.dmMessageViewport}>
                {dmLoading && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      zIndex: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'var(--yolo-glass-bg)'
                    }}
                  >
                    <Spin />
                  </div>
                )}
                <div ref={listWrapRef} className={styles.dmMessageList}>
                  {hasMore && (
                    <div style={{ textAlign: 'center', marginBottom: 8 }}>
                      <Button
                        type="link"
                        size="small"
                        loading={loadingOlder}
                        onClick={() => void loadOlderMessages()}
                      >
                        加载更早消息
                      </Button>
                    </div>
                  )}

                  {dmMessages.length === 0 && !dmLoading ? (
                    <div className={styles.emptyCenter}>
                      <Empty
                        description={`和 ${activeConv.peerUser.username} 打个招呼吧`}
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                      />
                    </div>
                  ) : (
                    dmMessages.map((msg) => {
                      const isSelf = String(msg.senderId) === String(userId);
                      return (
                        <div
                          key={msg.id}
                          className={`${styles.dmBubbleRow}${isSelf ? ` ${styles.dmBubbleRowSelf}` : ''}`}
                        >
                          <Avatar
                            size={30}
                            src={msg.sender?.avatar || undefined}
                            icon={<UserOutlined />}
                          />
                          <div
                            className={`${styles.dmBubbleCol}${isSelf ? ` ${styles.dmBubbleColSelf}` : ''}`}
                          >
                            <div
                              className={`${styles.dmBubble}${isSelf ? ` ${styles.dmBubbleSelf}` : ''}`}
                            >
                              {msg.content}
                            </div>
                            <span
                              className={styles.dmMsgTime}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                            >
                              <span>{dayjs(msg.createdAt).format('HH:mm')}</span>
                              {isSelf && msg.localStatus === 'sending' && (
                                <Tooltip title="发送中">
                                  <ClockCircleOutlined />
                                </Tooltip>
                              )}
                              {isSelf && msg.localStatus === 'failed' && (
                                <Button
                                  type="link"
                                  size="small"
                                  danger
                                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                                  icon={<ReloadOutlined />}
                                  onClick={() =>
                                    void dispatchSendMessage(msg.content, String(msg.id))
                                  }
                                >
                                  <ExclamationCircleOutlined style={{ marginRight: 2 }} />
                                  重发
                                </Button>
                              )}
                              {isSelf && !msg.localStatus && (
                                <span
                                  style={{
                                    color: msg.isRead
                                      ? 'var(--yolo-accent)'
                                      : 'var(--yolo-text-secondary)'
                                  }}
                                >
                                  {msg.isRead ? (
                                    <>
                                      <CheckOutlined /> 已读
                                    </>
                                  ) : (
                                    '未读'
                                  )}
                                </span>
                              )}
                              {!msg.localStatus && (
                                <Popconfirm
                                  title="删除这条消息？"
                                  okText="删除"
                                  cancelText="取消"
                                  onConfirm={() => void handleDeleteMessage(String(msg.id))}
                                >
                                  <Button
                                    type="text"
                                    size="small"
                                    danger
                                    className={styles.deleteBtn}
                                    style={{ padding: '0 2px', height: 'auto', fontSize: 12 }}
                                    icon={<DeleteOutlined />}
                                    aria-label="删除消息"
                                  />
                                </Popconfirm>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>
              </div>

              <div className={styles.dmComposer}>
                <Input.TextArea
                  autoSize={{ minRows: 1, maxRows: 4 }}
                  maxLength={1000}
                  placeholder="输入消息，按 Enter 发送，Shift+Enter 换行..."
                  value={dmInput}
                  onChange={(e) => setDmInput(e.target.value)}
                  onPressEnter={(e) => {
                    if (!e.shiftKey) {
                      e.preventDefault();
                      handleSendClick();
                    }
                  }}
                />
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  disabled={!dmInput.trim()}
                  onClick={handleSendClick}
                >
                  发送
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.emptyCenter}>
              <Empty
                description="选择左侧联系人或点击「发起私聊」开始对话"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          )}
        </div>
      )}

      <Modal
        title="发起新私聊"
        open={newChatOpen}
        footer={null}
        onCancel={() => setNewChatOpen(false)}
        destroyOnHidden
      >
        <Input
          autoFocus
          allowClear
          prefix={<SearchOutlined />}
          placeholder="输入用户名搜索想要私聊的用户..."
          value={userSearchKw}
          onChange={(e) => setUserSearchKw(e.target.value)}
          style={{ marginBottom: 12 }}
        />
        <Spin spinning={userSearchLoading}>
          {searchedUsers.length === 0 ? (
            <Empty description="暂无匹配用户" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 320,
                overflowY: 'auto'
              }}
            >
              {searchedUsers.map((u) => (
                <div
                  key={u.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border: '1px solid var(--yolo-border-color)',
                    background: 'var(--yolo-card-bg)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Avatar size={36} src={u.avatar || undefined} icon={<UserOutlined />} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: 'var(--yolo-text)' }}>{u.username}</div>
                      {u.bio && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--yolo-text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: 260
                          }}
                        >
                          {u.bio}
                        </div>
                      )}
                    </div>
                  </div>
                  <Button
                    type="primary"
                    size="small"
                    shape="round"
                    onClick={() => void handleStartChatWithUser(u)}
                  >
                    发消息
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Spin>
      </Modal>
    </div>
  );
};

/** 私聊会话头好友关系徽章（非好友仍可自由私信，提供一键加好友快捷转化入口） */
const DmFriendBadgeInner = ({ peerUserId }: { peerUserId: string }) => {
  const [relation, setRelation] = useState<FriendRelationStatus>('none');
  const [pendingReqId, setPendingReqId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let canceled = false;
    api.friendApi
      .getFriendRelation(peerUserId)
      .then((res) => {
        if (canceled) return;
        setRelation(res.data.status);
        setPendingReqId(res.data.pendingRequestId ? String(res.data.pendingRequestId) : null);
      })
      .catch(() => {
        // 关系查询失败不影响正常私聊
      });
    return () => {
      canceled = true;
    };
  }, [peerUserId]);

  const handleQuickAction = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (relation === 'pending_received' && pendingReqId) {
        await api.friendApi.acceptFriendRequest(pendingReqId);
        invalidateUserCardCache(peerUserId);
        setRelation('friend');
        setPendingReqId(null);
        message.success('已同意好友申请');
      } else {
        const res = await api.friendApi.sendFriendRequest(peerUserId, '');
        invalidateUserCardCache(peerUserId);
        if (res.data.autoAccepted) {
          setRelation('friend');
          setPendingReqId(null);
          message.success('已自动成为好友');
        } else {
          setRelation('pending_sent');
          setPendingReqId(String(res.data.id));
          message.success('好友申请已发送');
        }
      }
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setBusy(false);
    }
  };

  if (relation === 'self') return null;

  return (
    <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {relation === 'friend' && <Tag color="success">好友</Tag>}
      {relation === 'pending_sent' && <Tag color="processing">申请中</Tag>}
      {relation === 'pending_received' && (
        <Button size="small" type="primary" loading={busy} onClick={() => void handleQuickAction()}>
          同意好友申请
        </Button>
      )}
      {relation === 'none' && (
        <>
          <Tag>非好友</Tag>
          <Button
            size="small"
            icon={<UserAddOutlined />}
            loading={busy}
            onClick={() => void handleQuickAction()}
          >
            加好友
          </Button>
        </>
      )}
    </span>
  );
};

const DmFriendBadge = memo(DmFriendBadgeInner);

export default memo(DmPane);
