/*
 * @Description: 站内信内嵌「好友」管理工作区（好友列表 / 收到的申请 / 发出的申请 / 搜索添加好友）
 */

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  Input,
  Modal,
  Pagination,
  Popconfirm,
  Segmented,
  Spin,
  Tag,
  message
} from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  MessageOutlined,
  RollbackOutlined,
  SearchOutlined,
  UserAddOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/api';
import type {
  FriendItem,
  FriendRequestItem,
  SearchFriendUserItem
} from '@/api/services/friend/types';
import UserProfilePopover, { invalidateUserCardCache } from '@/components/UserProfilePopover';
import styles from './FriendsPane.module.scss';

export type FriendSubTab = 'friends' | 'received' | 'sent' | 'discover';

interface FriendsPaneProps {
  subTab: FriendSubTab;
  realtimeVersion: number;
  onSubTabChange: (nextSub: FriendSubTab) => void;
  onOpenDm: (peerUserId: string) => void;
  onPendingCountChange: (count: number) => void;
}

const PAGE_SIZE = 12;

const REQUEST_STATUS_TAG: Record<number, { label: string; color: string }> = {
  0: { label: '待处理', color: 'processing' },
  1: { label: '已同意', color: 'success' },
  2: { label: '已拒绝', color: 'error' },
  3: { label: '已撤回', color: 'default' }
};

const FriendsPane = ({
  subTab,
  realtimeVersion,
  onSubTabChange,
  onOpenDm,
  onPendingCountChange
}: FriendsPaneProps) => {
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [loading, setLoading] = useState(false);

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [friendsTotal, setFriendsTotal] = useState(0);
  const [pendingReceivedCount, setPendingReceivedCount] = useState(0);

  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const [requestsTotal, setRequestsTotal] = useState(0);

  const [discoverUsers, setDiscoverUsers] = useState<SearchFriendUserItem[]>([]);
  const [actionMap, setActionMap] = useState<Record<string, boolean>>({});

  // 编辑备注弹窗
  const [remarkTarget, setRemarkTarget] = useState<FriendItem | null>(null);
  const [remarkDraft, setRemarkDraft] = useState('');
  const [remarkSaving, setRemarkSaving] = useState(false);

  // 发送好友申请弹窗
  const [requestTarget, setRequestTarget] = useState<SearchFriendUserItem | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestSending, setRequestSending] = useState(false);

  const prevSubTabRef = useRef<FriendSubTab>(subTab);
  const requestSeqRef = useRef(0);

  const syncPendingCount = useCallback(
    (count: number) => {
      setPendingReceivedCount(count);
      onPendingCountChange(count);
    },
    [onPendingCountChange]
  );

  const loadFriends = useCallback(
    async (targetPage = pageNum) => {
      const seq = ++requestSeqRef.current;
      setLoading(true);
      try {
        const res = await api.friendApi.getFriends({
          pageNum: targetPage,
          pageSize: PAGE_SIZE,
          keyword: appliedKeyword || undefined
        });
        if (seq !== requestSeqRef.current) return;
        setFriends(res.data.list || []);
        setFriendsTotal(res.data.total || 0);
        syncPendingCount(res.data.pendingReceivedCount || 0);
      } catch {
        // 错误已由全局 HTTP 拦截器提示
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [pageNum, appliedKeyword, syncPendingCount]
  );

  const loadRequests = useCallback(
    async (box: 'received' | 'sent', targetPage = pageNum) => {
      const seq = ++requestSeqRef.current;
      setLoading(true);
      try {
        const res = await api.friendApi.getFriendRequests({
          box,
          pageNum: targetPage,
          pageSize: PAGE_SIZE
        });
        if (seq !== requestSeqRef.current) return;
        setRequests(res.data.list || []);
        setRequestsTotal(res.data.total || 0);
        syncPendingCount(res.data.pendingReceivedCount || 0);
      } catch {
        // 错误已由全局 HTTP 拦截器提示
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [pageNum, syncPendingCount]
  );

  const loadDiscover = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await api.friendApi.searchFriendUsers(appliedKeyword, 20);
      if (seq !== requestSeqRef.current) return;
      setDiscoverUsers(res.data || []);
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [appliedKeyword]);

  useEffect(() => {
    const subChanged = prevSubTabRef.current !== subTab;
    if (subChanged) {
      prevSubTabRef.current = subTab;
      if (pageNum !== 1) {
        setPageNum(1);
        return;
      }
    }

    if (subTab === 'friends') {
      void loadFriends(pageNum);
    } else if (subTab === 'received' || subTab === 'sent') {
      void loadRequests(subTab, pageNum);
    } else {
      void loadDiscover();
    }
  }, [subTab, pageNum, loadFriends, loadRequests, loadDiscover, realtimeVersion]);

  const handleSearch = (val: string) => {
    setPageNum(1);
    setAppliedKeyword(val.trim());
  };

  const handleSaveRemark = async () => {
    if (!remarkTarget || remarkSaving) return;
    setRemarkSaving(true);
    try {
      const res = await api.friendApi.updateFriendRemark(remarkTarget.userId, remarkDraft.trim());
      setFriends((prev) =>
        prev.map((item) =>
          item.userId === remarkTarget.userId ? { ...item, remark: res.data.remark } : item
        )
      );
      message.success('备注已更新');
      setRemarkTarget(null);
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setRemarkSaving(false);
    }
  };

  const handleRemoveFriend = async (item: FriendItem) => {
    const key = `rm-${item.userId}`;
    if (actionMap[key]) return;
    setActionMap((prev) => ({ ...prev, [key]: true }));
    try {
      await api.friendApi.removeFriend(item.userId);
      invalidateUserCardCache(item.userId);
      message.success('已解除好友关系（私聊历史已保留）');
      const nextList = friends.filter((row) => row.userId !== item.userId);
      setFriends(nextList);
      setFriendsTotal((prev) => Math.max(0, prev - 1));
      if (nextList.length === 0 && pageNum > 1) {
        setPageNum((p) => Math.max(1, p - 1));
      }
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setActionMap((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    const key = `acc-${requestId}`;
    if (actionMap[key]) return;
    setActionMap((prev) => ({ ...prev, [key]: true }));
    try {
      const accRes = await api.friendApi.acceptFriendRequest(requestId);
      invalidateUserCardCache(accRes.data?.friendUserId);
      message.success('已同意好友申请');
      if (subTab === 'received') {
        void loadRequests('received', pageNum);
      } else {
        void loadDiscover();
      }
      void api.friendApi
        .getFriends({ pageNum: 1, pageSize: 1 })
        .then((r) => {
          setFriendsTotal(r.data.total || 0);
          syncPendingCount(r.data.pendingReceivedCount || 0);
        })
        .catch(() => {
          // 后台角标同步失败忽略
        });
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setActionMap((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    const key = `rej-${requestId}`;
    if (actionMap[key]) return;
    setActionMap((prev) => ({ ...prev, [key]: true }));
    try {
      await api.friendApi.rejectFriendRequest(requestId);
      invalidateUserCardCache();
      message.success('已拒绝该申请');
      void loadRequests('received', pageNum);
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setActionMap((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    const key = `can-${requestId}`;
    if (actionMap[key]) return;
    setActionMap((prev) => ({ ...prev, [key]: true }));
    try {
      await api.friendApi.cancelFriendRequest(requestId);
      invalidateUserCardCache();
      message.success('已撤回申请');
      void loadRequests('sent', pageNum);
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setActionMap((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleSendFriendRequest = async () => {
    if (!requestTarget || requestSending) return;
    setRequestSending(true);
    try {
      const res = await api.friendApi.sendFriendRequest(requestTarget.id, requestMessage.trim());
      invalidateUserCardCache(requestTarget.id);
      if (res.data.autoAccepted) {
        message.success('对方已向你发送申请，已自动成为好友');
      } else {
        message.success('好友申请已发送');
      }
      setRequestTarget(null);
      setRequestMessage('');
      void loadDiscover();
    } catch {
      // 错误已由全局 HTTP 拦截器提示
    } finally {
      setRequestSending(false);
    }
  };

  return (
    <div className={styles.friendsPane}>
      <div className={styles.toolbar}>
        <Segmented
          size="small"
          value={subTab}
          onChange={(val) => onSubTabChange(val as FriendSubTab)}
          options={[
            { label: `好友列表${friendsTotal > 0 ? ` (${friendsTotal})` : ''}`, value: 'friends' },
            {
              label: (
                <Badge count={pendingReceivedCount} size="small" offset={[6, -2]}>
                  <span>收到的申请</span>
                </Badge>
              ),
              value: 'received'
            },
            { label: '发出的申请', value: 'sent' },
            { label: '添加好友', value: 'discover' }
          ]}
        />

        {(subTab === 'friends' || subTab === 'discover') && (
          <Input
            allowClear
            size="small"
            className={styles.searchInput}
            placeholder={
              subTab === 'friends' ? '搜索备注名或用户名' : '搜索用户名，或输入完整邮箱精确查找'
            }
            prefix={<SearchOutlined />}
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              if (!e.target.value) handleSearch('');
            }}
            onPressEnter={() => handleSearch(keyword)}
          />
        )}
      </div>

      <div className={styles.scrollBody}>
        <Spin spinning={loading}>
          {subTab === 'friends' && (
            <>
              {friends.length === 0 ? (
                <Empty
                  description={
                    appliedKeyword ? '没有匹配的好友' : '还没有好友，去「添加好友」认识新朋友吧'
                  }
                >
                  {!appliedKeyword && (
                    <Button
                      type="primary"
                      icon={<UserAddOutlined />}
                      onClick={() => onSubTabChange('discover')}
                    >
                      去添加好友
                    </Button>
                  )}
                </Empty>
              ) : (
                <div className={styles.cardGrid}>
                  {friends.map((item) => (
                    <div className={styles.userCard} key={item.friendshipId}>
                      <div className={styles.userMain}>
                        <UserProfilePopover userId={item.userId}>
                          <Avatar
                            size={44}
                            src={item.avatar || undefined}
                            icon={<UserOutlined />}
                            style={{ flexShrink: 0, background: 'var(--yolo-accent)' }}
                          />
                        </UserProfilePopover>
                        <div className={styles.userMeta}>
                          <div className={styles.nameRow}>
                            <span className={styles.username}>{item.remark || item.username}</span>
                            {item.remark && (
                              <span className={styles.originalName}>({item.username})</span>
                            )}
                          </div>
                          <div className={styles.bio} title={item.bio || ''}>
                            {item.bio || '这个人很懒，还没有留下签名'}
                          </div>
                          <div className={styles.subMeta}>
                            成为好友于 {dayjs(item.becameFriendAt).format('YYYY-MM-DD')}
                          </div>
                        </div>
                      </div>

                      <div className={styles.actions}>
                        <Button
                          size="small"
                          type="primary"
                          icon={<MessageOutlined />}
                          onClick={() => onOpenDm(item.userId)}
                        >
                          私信
                        </Button>
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => {
                            setRemarkTarget(item);
                            setRemarkDraft(item.remark || '');
                          }}
                        >
                          备注
                        </Button>
                        <Popconfirm
                          title="确认解除好友关系？"
                          description="解除后既有私聊记录会完整保留，双方仍可继续私信。"
                          okText="确认解除"
                          cancelText="取消"
                          onConfirm={() => void handleRemoveFriend(item)}
                        >
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            loading={Boolean(actionMap[`rm-${item.userId}`])}
                          />
                        </Popconfirm>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {friendsTotal > PAGE_SIZE && (
                <div className={styles.paginationWrap}>
                  <Pagination
                    current={pageNum}
                    pageSize={PAGE_SIZE}
                    total={friendsTotal}
                    showSizeChanger={false}
                    onChange={(p) => setPageNum(p)}
                  />
                </div>
              )}
            </>
          )}

          {(subTab === 'received' || subTab === 'sent') && (
            <>
              {requests.length === 0 ? (
                <Empty
                  description={subTab === 'received' ? '暂无收到的好友申请' : '暂无发出的申请'}
                />
              ) : (
                <div className={styles.cardGrid}>
                  {requests.map((req) => {
                    const peer = req.peerUser;
                    const tagMeta = REQUEST_STATUS_TAG[req.status] ?? {
                      label: '待处理',
                      color: 'processing'
                    };
                    return (
                      <div className={styles.userCard} key={req.id}>
                        <div className={styles.userMain}>
                          <UserProfilePopover userId={peer?.id}>
                            <Avatar
                              size={42}
                              src={peer?.avatar || undefined}
                              icon={<UserOutlined />}
                              style={{ flexShrink: 0, background: 'var(--yolo-accent)' }}
                            />
                          </UserProfilePopover>
                          <div className={styles.userMeta}>
                            <div className={styles.nameRow}>
                              <span className={styles.username}>
                                {peer?.username || '已注销用户'}
                              </span>
                              <Tag color={tagMeta.color}>{tagMeta.label}</Tag>
                            </div>
                            <div className={styles.bio} title={req.message || ''}>
                              附言：{req.message || '请求添加你为好友'}
                            </div>
                            <div className={styles.subMeta}>
                              {dayjs(req.createdAt).format('YYYY-MM-DD HH:mm')}
                            </div>
                          </div>
                        </div>

                        <div className={styles.actions}>
                          {subTab === 'received' && req.status === 0 && (
                            <>
                              <Button
                                size="small"
                                type="primary"
                                icon={<CheckOutlined />}
                                loading={Boolean(actionMap[`acc-${req.id}`])}
                                onClick={() => void handleAcceptRequest(req.id)}
                              >
                                同意
                              </Button>
                              <Button
                                size="small"
                                icon={<CloseOutlined />}
                                loading={Boolean(actionMap[`rej-${req.id}`])}
                                onClick={() => void handleRejectRequest(req.id)}
                              >
                                拒绝
                              </Button>
                            </>
                          )}
                          {subTab === 'sent' && req.status === 0 && (
                            <Button
                              size="small"
                              icon={<RollbackOutlined />}
                              loading={Boolean(actionMap[`can-${req.id}`])}
                              onClick={() => void handleCancelRequest(req.id)}
                            >
                              撤回
                            </Button>
                          )}
                          {peer?.id && (
                            <Button
                              size="small"
                              icon={<MessageOutlined />}
                              onClick={() => onOpenDm(peer.id)}
                            >
                              私信
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {requestsTotal > PAGE_SIZE && (
                <div className={styles.paginationWrap}>
                  <Pagination
                    current={pageNum}
                    pageSize={PAGE_SIZE}
                    total={requestsTotal}
                    showSizeChanger={false}
                    onChange={(p) => setPageNum(p)}
                  />
                </div>
              )}
            </>
          )}

          {subTab === 'discover' && (
            <>
              {discoverUsers.length === 0 ? (
                <Empty description="未找到匹配的站内用户" />
              ) : (
                <div className={styles.cardGrid}>
                  {discoverUsers.map((user) => (
                    <div className={styles.userCard} key={user.id}>
                      <div className={styles.userMain}>
                        <UserProfilePopover userId={user.id}>
                          <Avatar
                            size={42}
                            src={user.avatar || undefined}
                            icon={<UserOutlined />}
                            style={{ flexShrink: 0, background: 'var(--yolo-accent)' }}
                          />
                        </UserProfilePopover>
                        <div className={styles.userMeta}>
                          <div className={styles.nameRow}>
                            <span className={styles.username}>{user.username}</span>
                            {user.relationStatus === 'friend' && (
                              <Tag color="success">已是好友</Tag>
                            )}
                            {user.relationStatus === 'pending_sent' && (
                              <Tag color="processing">等待通过</Tag>
                            )}
                            {user.relationStatus === 'pending_received' && (
                              <Tag color="warning">待你同意</Tag>
                            )}
                          </div>
                          <div className={styles.bio} title={user.bio || ''}>
                            {user.bio || '这个人很懒，还没有留下签名'}
                          </div>
                        </div>
                      </div>

                      <div className={styles.actions}>
                        {user.relationStatus === 'none' && (
                          <Button
                            size="small"
                            type="primary"
                            icon={<UserAddOutlined />}
                            onClick={() => {
                              setRequestTarget(user);
                              setRequestMessage('');
                            }}
                          >
                            加好友
                          </Button>
                        )}
                        {user.relationStatus === 'pending_received' && user.pendingRequestId && (
                          <Button
                            size="small"
                            type="primary"
                            icon={<CheckOutlined />}
                            loading={Boolean(actionMap[`acc-${user.pendingRequestId}`])}
                            onClick={() => void handleAcceptRequest(user.pendingRequestId!)}
                          >
                            同意
                          </Button>
                        )}
                        <Button
                          size="small"
                          icon={<MessageOutlined />}
                          onClick={() => onOpenDm(user.id)}
                        >
                          私信
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Spin>
      </div>

      <Modal
        title={`修改备注 · ${remarkTarget?.username || ''}`}
        open={Boolean(remarkTarget)}
        okText="保存"
        cancelText="取消"
        confirmLoading={remarkSaving}
        onOk={() => void handleSaveRemark()}
        onCancel={() => setRemarkTarget(null)}
      >
        <Input
          maxLength={32}
          showCount
          placeholder="输入好友备注名（留空可清空备注）"
          value={remarkDraft}
          onChange={(e) => setRemarkDraft(e.target.value)}
          onPressEnter={() => void handleSaveRemark()}
        />
      </Modal>

      <Modal
        title={`添加好友 · ${requestTarget?.username || ''}`}
        open={Boolean(requestTarget)}
        okText="发送申请"
        cancelText="取消"
        confirmLoading={requestSending}
        onOk={() => void handleSendFriendRequest()}
        onCancel={() => setRequestTarget(null)}
      >
        <Input.TextArea
          rows={3}
          maxLength={200}
          showCount
          placeholder="可选填写验证附言，例如：看到你的 NestJS 文章，想交流一下"
          value={requestMessage}
          onChange={(e) => setRequestMessage(e.target.value)}
        />
      </Modal>
    </div>
  );
};

export default memo(FriendsPane);
