/*
 * @Description: 可复用用户资料气泡卡片（点击评论区头像/用户名弹出：查看简介与文章/阅读/粉丝统计、关注/取消关注、快捷发私信）
 */

import { memo, useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, Popover, Spin, message } from 'antd';
import {
  CheckOutlined,
  ClockCircleOutlined,
  GithubOutlined,
  MailOutlined,
  PlusOutlined,
  UserAddOutlined,
  UserOutlined
} from '@ant-design/icons';
import GiteeIcon from '@/components/Icons/GiteeIcon';
import api from '@/api';
import type { UserPublicCard } from '@/api/services/user/types';
import type { EntityId } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';

interface UserProfilePopoverProps {
  userId: EntityId | null | undefined;
  children: ReactNode;
}

const cardCache = new Map<string, { data: UserPublicCard; fetchedAt: number }>();
const CACHE_TTL_MS = 30000;

function buildViewerScopedCacheKey(
  viewerUserId: EntityId | null | undefined,
  targetUserId: EntityId
): string {
  const viewerScope = viewerUserId ? String(viewerUserId) : 'guest';
  return `${viewerScope}:${String(targetUserId)}`;
}

/**
 * 主动失效用户公开资料卡内存缓存（传 targetUserId 时精准清除目标用户，缺省时清空全部）
 */
export function invalidateUserCardCache(targetUserId?: EntityId): void {
  if (!targetUserId) {
    cardCache.clear();
    return;
  }
  const suffix = `:${String(targetUserId)}`;
  for (const key of Array.from(cardCache.keys())) {
    if (key.endsWith(suffix)) {
      cardCache.delete(key);
    }
  }
}

const UserProfilePopover = ({ userId, children }: UserProfilePopoverProps) => {
  const navigate = useNavigate();
  const { userId: currentUserId } = useAppSelector((state) => state.userInfo);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [card, setCard] = useState<UserPublicCard | null>(null);
  const [followLoading, setFollowLoading] = useState(false);
  const [friendLoading, setFriendLoading] = useState(false);

  const loadCard = useCallback(
    async (uid: string) => {
      const cacheKey = buildViewerScopedCacheKey(currentUserId, uid);
      const cached = cardCache.get(cacheKey);
      if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setCard(cached.data);
        return;
      }
      setLoading(true);
      try {
        const res = await api.userApi.getUserCard(uid);
        if (res.data) {
          cardCache.set(cacheKey, { data: res.data, fetchedAt: Date.now() });
          setCard(res.data);
        }
      } catch {
        // 请求失败已由全局 HTTP 拦截器提示
      } finally {
        setLoading(false);
      }
    },
    [currentUserId]
  );

  if (!userId) {
    return <>{children}</>;
  }

  const uid = String(userId);
  const isSelf = Boolean(currentUserId && String(currentUserId) === uid);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadCard(uid);
    }
  };

  const handleToggleFollow = async () => {
    if (!currentUserId) {
      setOpen(false);
      document.getElementById('auth-button')?.click();
      return;
    }
    if (!card || followLoading) return;
    setFollowLoading(true);
    try {
      const res = card.isFollowing
        ? await api.userApi.unfollowUser(uid)
        : await api.userApi.followUser(uid);
      const nextCard: UserPublicCard = {
        ...card,
        isFollowing: res.data.isFollowing,
        followerCount: res.data.followerCount
      };
      cardCache.set(buildViewerScopedCacheKey(currentUserId, uid), {
        data: nextCard,
        fetchedAt: Date.now()
      });
      setCard(nextCard);
      message.success(res.message);
    } catch {
      // 错误提示已由全局 HTTP 响应拦截器处理
    } finally {
      setFollowLoading(false);
    }
  };

  const handleDm = () => {
    setOpen(false);
    if (!currentUserId) {
      document.getElementById('auth-button')?.click();
      return;
    }
    navigate(`/notify?tab=dm&peerId=${encodeURIComponent(uid)}`);
  };

  const handleFriendAction = async () => {
    if (!currentUserId) {
      setOpen(false);
      document.getElementById('auth-button')?.click();
      return;
    }
    if (!card || friendLoading) return;
    const rel = card.friendRelation || 'none';
    if (rel === 'friend') {
      setOpen(false);
      navigate('/notify?tab=friends&sub=friends');
      return;
    }
    if (rel === 'pending_sent') return;

    setFriendLoading(true);
    try {
      const cacheKey = buildViewerScopedCacheKey(currentUserId, uid);
      if (rel === 'pending_received' && card.pendingRequestId) {
        await api.friendApi.acceptFriendRequest(card.pendingRequestId);
        const nextCard: UserPublicCard = {
          ...card,
          friendRelation: 'friend',
          pendingRequestId: null
        };
        cardCache.set(cacheKey, { data: nextCard, fetchedAt: Date.now() });
        setCard(nextCard);
        message.success('已同意好友申请');
      } else {
        const res = await api.friendApi.sendFriendRequest(uid, '');
        const nextRel = res.data.autoAccepted ? 'friend' : 'pending_sent';
        const nextCard: UserPublicCard = {
          ...card,
          friendRelation: nextRel,
          pendingRequestId: res.data.autoAccepted ? null : res.data.id
        };
        cardCache.set(cacheKey, { data: nextCard, fetchedAt: Date.now() });
        setCard(nextCard);
        message.success(res.data.autoAccepted ? '已自动成为好友' : '好友申请已发送');
      }
    } catch {
      // 错误提示已由全局 HTTP 响应拦截器处理
    } finally {
      setFriendLoading(false);
    }
  };

  const popoverBody = (
    <div style={{ width: 272, padding: '4px 2px' }}>
      <Spin spinning={loading}>
        {card ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar
                size={46}
                src={card.avatar || undefined}
                icon={<UserOutlined />}
                style={{ flexShrink: 0, background: 'var(--yolo-accent)' }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15, color: 'var(--yolo-text)' }}>
                    {card.username}
                  </strong>
                </div>
                <div
                  style={{
                    marginTop: 2,
                    fontSize: 12,
                    color: 'var(--yolo-text-secondary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                  title={card.bio || ''}
                >
                  {card.bio || '这个人很懒，还没有留下签名'}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 6,
                padding: '8px 6px',
                borderRadius: 10,
                background: 'var(--yolo-bg)',
                textAlign: 'center'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {card.articleCount}
                </div>
                <div style={{ fontSize: 11, color: 'var(--yolo-text-secondary)' }}>文章</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {card.totalViews}
                </div>
                <div style={{ fontSize: 11, color: 'var(--yolo-text-secondary)' }}>阅读</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {card.followerCount}
                </div>
                <div style={{ fontSize: 11, color: 'var(--yolo-text-secondary)' }}>粉丝</div>
              </div>
            </div>

            {(card.githubUrl || card.giteeUrl) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {card.githubUrl && (
                  <a
                    href={card.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="author-social-btn"
                  >
                    <GithubOutlined />
                    <span>GitHub</span>
                  </a>
                )}
                {card.giteeUrl && (
                  <a
                    href={card.giteeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="author-social-btn"
                  >
                    <GiteeIcon />
                    <span>Gitee</span>
                  </a>
                )}
              </div>
            )}

            {!isSelf && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button
                    block
                    size="small"
                    type={card.isFollowing ? 'default' : 'primary'}
                    icon={card.isFollowing ? <CheckOutlined /> : <PlusOutlined />}
                    loading={followLoading}
                    onClick={() => void handleToggleFollow()}
                  >
                    {card.isFollowing ? '已关注' : '关注'}
                  </Button>
                  <Button block size="small" icon={<MailOutlined />} onClick={handleDm}>
                    私信
                  </Button>
                </div>
                <Button
                  block
                  size="small"
                  disabled={card.friendRelation === 'pending_sent'}
                  type={card.friendRelation === 'pending_received' ? 'primary' : 'default'}
                  icon={
                    card.friendRelation === 'friend' ||
                    card.friendRelation === 'pending_received' ? (
                      <CheckOutlined />
                    ) : card.friendRelation === 'pending_sent' ? (
                      <ClockCircleOutlined />
                    ) : (
                      <UserAddOutlined />
                    )
                  }
                  loading={friendLoading}
                  onClick={() => void handleFriendAction()}
                >
                  {card.friendRelation === 'friend'
                    ? '已是好友'
                    : card.friendRelation === 'pending_sent'
                      ? '等待好友确认'
                      : card.friendRelation === 'pending_received'
                        ? '同意好友申请'
                        : '加好友'}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ minHeight: 80 }} />
        )}
      </Spin>
    </div>
  );

  return (
    <Popover
      trigger={['click']}
      open={open}
      onOpenChange={handleOpenChange}
      content={popoverBody}
      placement="bottomLeft"
      getPopupContainer={() => document.body}
    >
      <span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
        {children}
      </span>
    </Popover>
  );
};

export default memo(UserProfilePopover);
