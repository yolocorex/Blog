/*
 * @Description: 站内信中心（互动通知 + 高性能一对一实时私聊 + 企业级系统公告中心）
 */

import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar, Button, Empty, Pagination, Popconfirm, Segmented, Spin, Tag, message } from 'antd';
import {
  BellOutlined,
  CheckOutlined,
  DeleteOutlined,
  MailOutlined,
  NotificationOutlined,
  UserOutlined,
  UserSwitchOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import dayjs from 'dayjs';
import api from '@/api';
import type { NotificationItem } from '@/api/services/notification';
import type { AnnouncementItem, AnnouncementLevel } from '@/api/services/announcement';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setUnreadSummary } from '@/store/modules/notification';
import DmPane from './DmPane';
import FriendsPane, { type FriendSubTab } from './FriendsPane';
import styles from './index.module.scss';

const TYPE_TAG: Record<number, { label: string; color: string }> = {
  1: { label: '评论', color: 'blue' },
  2: { label: '回复', color: 'cyan' },
  3: { label: '收藏', color: 'gold' },
  4: { label: '点赞', color: 'magenta' },
  5: { label: '私聊', color: 'purple' },
  6: { label: '公告', color: 'red' },
  7: { label: '关注', color: 'green' },
  8: { label: '好友申请', color: 'orange' },
  9: { label: '好友通过', color: 'success' }
};

const LEVEL_TAG: Record<string, { label: string; color: string }> = {
  info: { label: '常规公告', color: 'blue' },
  warning: { label: '提醒预警', color: 'orange' },
  important: { label: '重要公告', color: 'red' }
};

const resolveFriendSubTab = (raw: string | null): FriendSubTab =>
  raw === 'received' || raw === 'sent' || raw === 'discover' ? raw : 'friends';

const Notify = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { summary, wsConnected, realtimeVersion } = useAppSelector((state) => state.notification);

  const initialTab = searchParams.get('tab') || 'interaction';
  const peerIdParam = searchParams.get('peerId');

  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [friendSubTab, setFriendSubTab] = useState<FriendSubTab>(() =>
    resolveFriendSubTab(searchParams.get('sub'))
  );
  const [pendingFriendCount, setPendingFriendCount] = useState<number>(0);
  const [category, setCategory] = useState<'interaction' | 'comment' | 'like' | 'favorite'>(
    'interaction'
  );
  const [noticePage, setNoticePage] = useState(1);
  const [noticeTotal, setNoticeTotal] = useState(0);
  const [notices, setNotices] = useState<NotificationItem[]>([]);
  const [noticeLoading, setNoticeLoading] = useState(false);

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [annLevel, setAnnLevel] = useState<AnnouncementLevel | ''>('');
  const [annTotal, setAnnTotal] = useState(0);
  const [annPage, setAnnPage] = useState(1);
  const [annLoading, setAnnLoading] = useState(false);

  const switchTab = (nextKey: string, extra?: Record<string, string>) => {
    setActiveTab(nextKey);
    if (nextKey === 'friends' && extra?.sub) {
      setFriendSubTab(resolveFriendSubTab(extra.sub));
    }
    setSearchParams({ tab: nextKey, ...(extra || {}) }, { replace: true });
  };

  // 响应站内或外部指向 /notify?tab=...&sub=... 的 URL 切换
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
    if (tabParam === 'friends') {
      const nextSub = resolveFriendSubTab(searchParams.get('sub'));
      setFriendSubTab((prev) => (prev !== nextSub ? nextSub : prev));
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // 初始化及实时推送时同步左侧「好友」待处理申请角标
  const syncPendingFriendCount = useCallback(async () => {
    try {
      const res = await api.friendApi.getFriendRequests({
        box: 'received',
        pageNum: 1,
        pageSize: 1
      });
      setPendingFriendCount(res.data.pendingReceivedCount || 0);
    } catch {
      // 角标同步失败不影响站内信主体使用
    }
  }, []);

  useEffect(() => {
    void syncPendingFriendCount();
  }, [syncPendingFriendCount, realtimeVersion]);

  const loadNotices = useCallback(
    async (page = noticePage, cat = category) => {
      setNoticeLoading(true);
      try {
        const res = await api.notificationApi.getNotifications({
          pageNum: page,
          pageSize: 12,
          category: cat
        });
        setNotices(res.data.list || []);
        setNoticeTotal(res.data.total || 0);
      } finally {
        setNoticeLoading(false);
      }
    },
    [noticePage, category]
  );

  const loadAnnouncements = useCallback(
    async (page = annPage, level = annLevel) => {
      setAnnLoading(true);
      try {
        const res = await api.announcementApi.getPublicAnnouncements({
          pageNum: page,
          pageSize: 10,
          level: level || undefined
        });
        setAnnouncements(res.data.list || []);
        setAnnTotal(res.data.total || 0);
      } finally {
        setAnnLoading(false);
      }
    },
    [annPage, annLevel]
  );

  useEffect(() => {
    if (activeTab === 'interaction') {
      void loadNotices(noticePage, category);
    } else if (activeTab === 'announcements') {
      void loadAnnouncements(annPage, annLevel);
    }
  }, [activeTab, category, noticePage, annPage, annLevel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (realtimeVersion > 0 && activeTab === 'interaction') {
      void loadNotices(noticePage, category);
    }
  }, [realtimeVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNoticeClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      const res = await api.notificationApi.markNotificationRead(item.id);
      if (res.data) dispatch(setUnreadSummary(res.data));
      setNotices((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
    }
    if (item.type === 8) {
      switchTab('friends', { sub: 'received' });
      return;
    }
    if (item.type === 9) {
      switchTab('friends', { sub: 'friends' });
      return;
    }
    if (item.articleId) {
      navigate(`/article/${item.articleId}`);
    }
  };

  const handleMarkAllRead = async () => {
    const res = await api.notificationApi.markAllNotificationsRead(category);
    if (res.data) dispatch(setUnreadSummary(res.data));
    setNotices((prev) => prev.map((n) => ({ ...n, isRead: true })));
    message.success('已全部标为已读');
  };

  const handleDeleteNotice = async (id: string) => {
    const res = await api.notificationApi.deleteNotification(id);
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    await loadNotices(noticePage, category);
  };

  const handleMarkAnnouncementRead = async (id: string) => {
    const res = await api.announcementApi.markAnnouncementRead(id);
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true } : a)));
  };

  const handleMarkAllAnnouncementsRead = async () => {
    const res = await api.announcementApi.markAllAnnouncementsRead();
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    setAnnouncements((prev) => prev.map((a) => ({ ...a, isRead: true })));
    message.success('已将全部公告标为已读');
  };

  const handleDismissAnnouncement = async (id: string) => {
    const res = await api.announcementApi.dismissAnnouncement(id);
    if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
    message.success('已删除该系统公告');
    await loadAnnouncements(annPage, annLevel);
  };

  const announcementUnread = Number(summary.announcementUnread || 0);

  return (
    <div className={styles.shell}>
      <aside className={styles.navRail}>
        <div>
          <div className={styles.railHeader}>
            <h2 className={styles.railTitle}>站内信</h2>
            <div className={styles.railSub}>互动通知 · 私聊 · 好友 · 公告</div>
          </div>

          <nav className={styles.navList} aria-label="站内信分类导航">
            <button
              type="button"
              className={`${styles.navItem}${activeTab === 'interaction' ? ` ${styles.navItemActive}` : ''}`}
              onClick={() => switchTab('interaction')}
            >
              <BellOutlined />
              <span>互动通知</span>
              {summary.interactionUnread > 0 && (
                <span className={styles.navBadge}>{summary.interactionUnread}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.navItem}${activeTab === 'dm' ? ` ${styles.navItemActive}` : ''}`}
              onClick={() => switchTab('dm')}
            >
              <MailOutlined />
              <span>私聊消息</span>
              {summary.dmUnread > 0 && <span className={styles.navBadge}>{summary.dmUnread}</span>}
            </button>

            <button
              type="button"
              className={`${styles.navItem}${activeTab === 'friends' ? ` ${styles.navItemActive}` : ''}`}
              onClick={() => switchTab('friends', { sub: friendSubTab })}
            >
              <UserSwitchOutlined />
              <span>好友</span>
              {pendingFriendCount > 0 && (
                <span className={styles.navBadge}>{pendingFriendCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.navItem}${activeTab === 'announcements' ? ` ${styles.navItemActive}` : ''}`}
              onClick={() => switchTab('announcements')}
            >
              <NotificationOutlined />
              <span>系统公告</span>
              {announcementUnread > 0 && (
                <span className={styles.navBadge}>{announcementUnread}</span>
              )}
            </button>
          </nav>
        </div>

        <div className={styles.statusCard}>
          <span
            className={`${styles.statusDot} ${wsConnected ? styles.statusOnline : styles.statusFallback}`}
          />
          <span>{wsConnected ? '实时消息通道已连接' : '自动同步模式运行中'}</span>
        </div>
      </aside>

      <div className={styles.mobileNavBar}>
        <Segmented
          block
          value={activeTab}
          options={[
            {
              label: `互动${summary.interactionUnread > 0 ? ` (${summary.interactionUnread})` : ''}`,
              value: 'interaction'
            },
            {
              label: `私聊${summary.dmUnread > 0 ? ` (${summary.dmUnread})` : ''}`,
              value: 'dm'
            },
            {
              label: `好友${pendingFriendCount > 0 ? ` (${pendingFriendCount})` : ''}`,
              value: 'friends'
            },
            {
              label: `公告${announcementUnread > 0 ? ` (${announcementUnread})` : ''}`,
              value: 'announcements'
            }
          ]}
          onChange={(val) => switchTab(String(val))}
        />
      </div>

      <section className={styles.workspace}>
        {activeTab === 'interaction' && (
          <>
            <div className={styles.workspaceHeader}>
              <Segmented
                size="small"
                value={category}
                options={[
                  { label: '全部互动', value: 'interaction' },
                  { label: '评论与回复', value: 'comment' },
                  { label: '点赞', value: 'like' },
                  { label: '收藏', value: 'favorite' }
                ]}
                onChange={(val) => {
                  setCategory(val as typeof category);
                  setNoticePage(1);
                }}
              />
              <Button
                size="small"
                icon={<CheckOutlined />}
                disabled={summary.interactionUnread === 0}
                onClick={() => void handleMarkAllRead()}
              >
                全部已读
              </Button>
            </div>

            <div className={styles.workspaceBody}>
              <Spin spinning={noticeLoading}>
                {notices.length === 0 ? (
                  <div className={styles.emptyCenter}>
                    <Empty
                      description="暂时没有新的互动通知"
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                    />
                  </div>
                ) : (
                  <div className={styles.noticeList}>
                    {notices.map((item) => {
                      const tag = TYPE_TAG[item.type] || TYPE_TAG[1]!;
                      return (
                        <div
                          key={item.id}
                          className={`${styles.noticeCard}${item.isRead ? '' : ` ${styles.noticeUnread}`}`}
                          onClick={() => void handleNoticeClick(item)}
                        >
                          {!item.isRead && <span className={styles.unreadDot} />}
                          <Avatar
                            size={38}
                            src={item.sender?.avatar || undefined}
                            icon={<UserOutlined />}
                          />
                          <div className={styles.noticeBody}>
                            <div className={styles.noticeHead}>
                              <Tag color={tag.color} style={{ marginInlineEnd: 0 }}>
                                {tag.label}
                              </Tag>
                              <span className={styles.noticeTitle}>{item.title}</span>
                              <span className={styles.noticeTime}>
                                {dayjs(item.createdAt).format('MM-DD HH:mm')}
                              </span>
                            </div>
                            <div className={styles.noticeDesc}>
                              {item.content || item.article?.title || ''}
                            </div>
                          </div>
                          <Popconfirm
                            title="确认删除该通知？"
                            okText="删除"
                            cancelText="取消"
                            onConfirm={(e) => {
                              e?.stopPropagation();
                              void handleDeleteNotice(item.id);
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
                      );
                    })}
                  </div>
                )}
              </Spin>

              {noticeTotal > 12 && (
                <div className={styles.paginationWrap}>
                  <Pagination
                    current={noticePage}
                    pageSize={12}
                    total={noticeTotal}
                    showSizeChanger={false}
                    onChange={setNoticePage}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'dm' && (
          <DmPane
            peerIdParam={peerIdParam}
            onConsumePeerParam={() => setSearchParams({ tab: 'dm' }, { replace: true })}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsPane
            subTab={friendSubTab}
            realtimeVersion={realtimeVersion}
            onSubTabChange={(nextSub) => {
              setFriendSubTab(nextSub);
              setSearchParams({ tab: 'friends', sub: nextSub }, { replace: true });
            }}
            onOpenDm={(peerUserId) => switchTab('dm', { peerId: peerUserId })}
            onPendingCountChange={setPendingFriendCount}
          />
        )}

        {activeTab === 'announcements' && (
          <>
            <div className={styles.workspaceHeader}>
              <Segmented
                size="small"
                value={annLevel}
                options={[
                  { label: '全部公告', value: '' },
                  { label: '重要公告', value: 'important' },
                  { label: '提醒预警', value: 'warning' },
                  { label: '常规公告', value: 'info' }
                ]}
                onChange={(val) => {
                  setAnnLevel(val as AnnouncementLevel | '');
                  setAnnPage(1);
                }}
              />
              <Button
                size="small"
                icon={<CheckOutlined />}
                disabled={announcementUnread === 0}
                onClick={() => void handleMarkAllAnnouncementsRead()}
              >
                全部已读
              </Button>
            </div>

            <div className={styles.workspaceBody}>
              <Spin spinning={annLoading}>
                {announcements.length === 0 ? (
                  <div className={styles.emptyCenter}>
                    <Empty description="暂无系统公告" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  </div>
                ) : (
                  <div className={styles.noticeList}>
                    {announcements.map((ann) => {
                      const lv = LEVEL_TAG[ann.level] || LEVEL_TAG.info!;
                      return (
                        <div
                          key={ann.id}
                          className={`${styles.noticeCard}${ann.isRead ? '' : ` ${styles.noticeUnread}`}`}
                          onClick={() => !ann.isRead && void handleMarkAnnouncementRead(ann.id)}
                        >
                          {!ann.isRead && <span className={styles.unreadDot} />}
                          <div className={styles.noticeBody}>
                            <div className={styles.noticeHead}>
                              {ann.isPinned && (
                                <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                                  置顶
                                </Tag>
                              )}
                              <Tag color={lv.color} style={{ marginInlineEnd: 0 }}>
                                {lv.label}
                              </Tag>
                              {ann.isExpired && (
                                <Tag color="default" style={{ marginInlineEnd: 0 }}>
                                  已过期
                                </Tag>
                              )}
                              <span className={styles.noticeTitle}>{ann.title}</span>
                              <span className={styles.noticeTime}>
                                {ann.publisherName} ·{' '}
                                {dayjs(ann.publishedAt || ann.createdAt).format('YYYY-MM-DD HH:mm')}
                              </span>
                            </div>
                            <div className={styles.noticeDesc}>
                              <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                rehypePlugins={[rehypeSanitize]}
                              >
                                {ann.content}
                              </ReactMarkdown>
                            </div>
                          </div>
                          <Popconfirm
                            title="确认从我的站内信中删除该公告？"
                            okText="删除"
                            cancelText="取消"
                            onConfirm={(e) => {
                              e?.stopPropagation();
                              void handleDismissAnnouncement(ann.id);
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
                      );
                    })}
                  </div>
                )}
              </Spin>

              {annTotal > 10 && (
                <div className={styles.paginationWrap}>
                  <Pagination
                    current={annPage}
                    pageSize={10}
                    total={annTotal}
                    showSizeChanger={false}
                    onChange={setAnnPage}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default Notify;
