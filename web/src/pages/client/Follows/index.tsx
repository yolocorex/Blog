/*
 * @Description: 独立「我的关注 / 我的粉丝」前台页面模块（与个人中心、我的收藏、站内信平级）
 */

import { memo, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar, Button, Empty, Input, Pagination, Segmented, Spin, Tag, message } from 'antd';
import {
  CheckOutlined,
  MessageOutlined,
  PlusOutlined,
  SearchOutlined,
  SwapOutlined,
  TeamOutlined,
  UserOutlined
} from '@ant-design/icons';
import api from '@/api';
import type { FollowUserItem } from '@/api/services/user/types';
import { useAppDispatch } from '@/store/hooks';
import { updateUser } from '@/store/modules/user';
import UserProfilePopover from '@/components/UserProfilePopover';
import styles from './index.module.scss';

type FollowTab = 'following' | 'followers';

const PAGE_SIZE = 12;

const resolveTab = (searchParams: URLSearchParams): FollowTab => {
  const raw = searchParams.get('tab') || searchParams.get('sub');
  return raw === 'followers' ? 'followers' : 'following';
};

const Follows = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<FollowTab>(() => resolveTab(searchParams));
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<FollowUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [followingTotal, setFollowingTotal] = useState(0);
  const [followersTotal, setFollowersTotal] = useState(0);
  const [actionLoadingMap, setActionLoadingMap] = useState<Record<string, boolean>>({});

  // 响应外部路由跳转（如顶栏「我的关注」或首页名片「粉丝」数字）
  useEffect(() => {
    const nextTab = resolveTab(searchParams);
    setActiveTab((prev) => {
      if (prev !== nextTab) {
        setPageNum(1);
        return nextTab;
      }
      return prev;
    });
  }, [searchParams]);

  const fetchFollows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.userApi.getMyFollows({
        type: activeTab,
        pageNum,
        pageSize: PAGE_SIZE,
        keyword: appliedKeyword || undefined
      });
      const data = res.data;
      setList(data.list || []);
      setTotal(data.total || 0);
      setFollowingTotal(data.followingTotal || 0);
      setFollowersTotal(data.followersTotal || 0);
      dispatch(
        updateUser({
          followingCount: data.followingTotal || 0,
          followerCount: data.followersTotal || 0
        })
      );
    } finally {
      setLoading(false);
    }
  }, [activeTab, pageNum, appliedKeyword, dispatch]);

  useEffect(() => {
    void fetchFollows();
  }, [fetchFollows]);

  const handleTabChange = (nextTab: FollowTab) => {
    setActiveTab(nextTab);
    setPageNum(1);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleSearch = (val: string) => {
    setPageNum(1);
    setAppliedKeyword(val.trim());
  };

  const handleToggleFollow = async (item: FollowUserItem) => {
    const uid = String(item.id);
    if (actionLoadingMap[uid]) return;

    setActionLoadingMap((prev) => ({ ...prev, [uid]: true }));
    try {
      if (item.isFollowing) {
        const res = await api.userApi.unfollowUser(uid);
        message.success('已取消关注');
        const nextFollowingTotal = Math.max(0, followingTotal - 1);
        setFollowingTotal(nextFollowingTotal);
        dispatch(updateUser({ followingCount: nextFollowingTotal }));

        if (activeTab === 'following') {
          setList((prev) => prev.filter((row) => String(row.id) !== uid));
          setTotal((prev) => Math.max(0, prev - 1));
        } else {
          setList((prev) =>
            prev.map((row) =>
              String(row.id) === uid
                ? {
                    ...row,
                    isFollowing: false,
                    isMutual: false,
                    followerCount: res.data?.followerCount ?? Math.max(0, row.followerCount - 1)
                  }
                : row
            )
          );
        }
      } else {
        const res = await api.userApi.followUser(uid);
        message.success('关注成功');
        const nextFollowingTotal = followingTotal + 1;
        setFollowingTotal(nextFollowingTotal);
        dispatch(updateUser({ followingCount: nextFollowingTotal }));

        setList((prev) =>
          prev.map((row) =>
            String(row.id) === uid
              ? {
                  ...row,
                  isFollowing: true,
                  isMutual: activeTab === 'followers' ? true : row.isMutual,
                  followerCount: res.data?.followerCount ?? row.followerCount + 1
                }
              : row
          )
        );
      }
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [uid]: false }));
    }
  };

  const handleSendDm = (item: FollowUserItem) => {
    navigate(`/notify?tab=dm&peerId=${encodeURIComponent(String(item.id))}`);
  };

  return (
    <div className={styles.followsPage}>
      <div className={styles.headerCard}>
        <div className={styles.titleGroup}>
          <h1 className={styles.pageTitle}>
            <TeamOutlined />
            <span>我的关注</span>
          </h1>
          <span className={styles.pageSubtitle}>
            管理你关注的创作者与关注你的粉丝，随时查看动态与发起私信
          </span>
        </div>

        <div className={styles.statsGroup}>
          <div
            className={`${styles.statPill} ${activeTab === 'following' ? styles.statPillActive : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => handleTabChange('following')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTabChange('following');
              }
            }}
          >
            <span className={styles.statValue}>{followingTotal}</span>
            <span className={styles.statLabel}>我的关注</span>
          </div>

          <div
            className={`${styles.statPill} ${activeTab === 'followers' ? styles.statPillActive : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => handleTabChange('followers')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTabChange('followers');
              }
            }}
          >
            <span className={styles.statValue}>{followersTotal}</span>
            <span className={styles.statLabel}>我的粉丝</span>
          </div>
        </div>
      </div>

      <div className={styles.contentCard}>
        <div className={styles.toolbar}>
          <Segmented<FollowTab>
            value={activeTab}
            onChange={handleTabChange}
            options={[
              { label: `我的关注（${followingTotal}）`, value: 'following' },
              { label: `我的粉丝（${followersTotal}）`, value: 'followers' }
            ]}
          />

          <Input.Search
            className={styles.searchInput}
            allowClear
            placeholder="搜索用户名"
            prefix={<SearchOutlined />}
            value={keyword}
            onChange={(e) => {
              const val = e.target.value;
              setKeyword(val);
              if (!val.trim() && appliedKeyword) {
                setPageNum(1);
                setAppliedKeyword('');
              }
            }}
            onSearch={handleSearch}
          />
        </div>

        <Spin spinning={loading}>
          {list.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                appliedKeyword
                  ? `未找到匹配「${appliedKeyword}」的用户`
                  : activeTab === 'following'
                    ? '你还没有关注任何作者，去文章评论区发现志同道合的朋友吧'
                    : '暂时还没有粉丝，多发布优质文章或参与评论互动吧'
              }
              style={{ padding: '48px 0' }}
            />
          ) : (
            <div className={styles.userGrid}>
              {list.map((item) => {
                const uid = String(item.id);
                const pending = Boolean(actionLoadingMap[uid]);
                return (
                  <div key={uid} className={styles.userCard}>
                    <div className={styles.userMain}>
                      <UserProfilePopover userId={item.id}>
                        <span className={styles.avatarTrigger}>
                          <Avatar
                            size={48}
                            src={item.avatar || undefined}
                            icon={<UserOutlined />}
                            style={{ background: 'var(--yolo-accent)' }}
                          />
                        </span>
                      </UserProfilePopover>

                      <div className={styles.userMeta}>
                        <div className={styles.nameRow}>
                          <UserProfilePopover userId={item.id}>
                            <span className={styles.username}>{item.username}</span>
                          </UserProfilePopover>

                          {item.isMutual && (
                            <Tag
                              color="processing"
                              icon={<SwapOutlined />}
                              style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px' }}
                            >
                              互相关注
                            </Tag>
                          )}
                        </div>

                        <div
                          className={styles.bio}
                          title={item.bio || '这个人很懒，还没有写个人简介'}
                        >
                          {item.bio?.trim() || '这个人很懒，还没有写个人简介'}
                        </div>

                        <div className={styles.metrics}>
                          <span>文章 {item.articleCount}</span>
                          <span>粉丝 {item.followerCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.actions}>
                      <Button
                        size="small"
                        shape="round"
                        type={item.isFollowing ? 'default' : 'primary'}
                        loading={pending}
                        icon={item.isFollowing ? <CheckOutlined /> : <PlusOutlined />}
                        onClick={() => void handleToggleFollow(item)}
                      >
                        {item.isFollowing ? '已关注' : activeTab === 'followers' ? '回关' : '关注'}
                      </Button>

                      <Button
                        size="small"
                        shape="round"
                        icon={<MessageOutlined />}
                        onClick={() => handleSendDm(item)}
                      >
                        私信
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Spin>

        {total > PAGE_SIZE && (
          <div className={styles.paginationWrap}>
            <Pagination
              size="small"
              current={pageNum}
              pageSize={PAGE_SIZE}
              total={total}
              showTotal={(t) => `共 ${t} 位用户`}
              onChange={(nextPage) => setPageNum(nextPage)}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(Follows);
