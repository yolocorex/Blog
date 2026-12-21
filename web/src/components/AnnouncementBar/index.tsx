/*
 * @Description: 企业级前台全局系统公告组件（多条自动轮播+悬停暂停 + 单条关闭记忆 + 未读重要弹窗队列 + 安全 Markdown 渲染 + 历史公告直达）
 */
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, Tag } from 'antd';
import {
  CloseOutlined,
  LeftOutlined,
  NotificationOutlined,
  RightOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import dayjs from 'dayjs';
import api from '@/api';
import type { AnnouncementItem } from '@/api/services/announcement';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setUnreadSummary } from '@/store/modules/notification';
import styles from './index.module.scss';

const GUEST_READ_STORAGE_KEY = 'yolo_guest_read_announcements';
const DISMISSED_BANNERS_KEY = 'yolo_dismissed_banner_ids';
const CAROUSEL_INTERVAL_MS = 6000;

function readIdSet(storage: Storage, key: string): Set<string> {
  try {
    const raw = storage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function appendIdSet(storage: Storage, key: string, id: string): void {
  try {
    const set = readIdSet(storage, key);
    set.add(String(id));
    storage.setItem(key, JSON.stringify([...set].slice(-50)));
  } catch {
    // 隐私模式忽略
  }
}

const LEVEL_LABEL: Record<string, { text: string; color: string }> = {
  info: { text: '公告', color: 'blue' },
  warning: { text: '提醒', color: 'orange' },
  important: { text: '重要公告', color: 'red' }
};

const AnnouncementBar = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { userId } = useAppSelector((state) => state.userInfo);
  const { latestAnnouncement } = useAppSelector((state) => state.notification);

  const [banners, setBanners] = useState<AnnouncementItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    typeof sessionStorage !== 'undefined'
      ? [...readIdSet(sessionStorage, DISMISSED_BANNERS_KEY)]
      : []
  );
  const [bannerIndex, setBannerIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [modalQueue, setModalQueue] = useState<AnnouncementItem[]>([]);

  const loadActive = useCallback(async () => {
    try {
      const res = await api.announcementApi.getActiveAnnouncements();
      const nextBanners = res.data?.banners || [];
      const nextModals = res.data?.modals || [];
      setBanners(nextBanners);
      setBannerIndex(0);

      const guestRead = readIdSet(localStorage, GUEST_READ_STORAGE_KEY);
      const unreadModals = nextModals.filter((m) =>
        userId ? !m.isRead : !guestRead.has(String(m.id))
      );
      if (unreadModals.length > 0) {
        setModalQueue(unreadModals);
      }
    } catch {
      // 公告拉取失败不阻断前台渲染
    }
  }, [userId]);

  useEffect(() => {
    void loadActive();
  }, [loadActive]);

  useEffect(() => {
    if (!latestAnnouncement) return;
    setDismissedIds((prev) => prev.filter((id) => id !== String(latestAnnouncement.id)));
    void loadActive();
  }, [latestAnnouncement, loadActive]);

  const visibleBanners = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    return banners.filter((b) => !dismissedSet.has(String(b.id)));
  }, [banners, dismissedIds]);

  // 多条公告每 6s 自动轮播，悬停暂停
  useEffect(() => {
    if (visibleBanners.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setBannerIndex((i) => (i + 1) % visibleBanners.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [visibleBanners.length, paused]);

  const activeModal = modalQueue[0] || null;

  const handleConfirmModal = async () => {
    if (!activeModal) return;
    const id = String(activeModal.id);
    setModalQueue((prev) => prev.slice(1));
    if (userId) {
      try {
        const res = await api.announcementApi.markAnnouncementRead(id);
        if (res.data?.summary) dispatch(setUnreadSummary(res.data.summary));
      } catch {
        // 静默忽略
      }
    } else {
      appendIdSet(localStorage, GUEST_READ_STORAGE_KEY, id);
    }
  };

  const handleDismissCurrentBanner = (id: string) => {
    appendIdSet(sessionStorage, DISMISSED_BANNERS_KEY, id);
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setBannerIndex(0);
  };

  const currentBanner =
    visibleBanners.length > 0 ? visibleBanners[bannerIndex % visibleBanners.length] : null;
  const levelInfo = currentBanner ? LEVEL_LABEL[currentBanner.level] || LEVEL_LABEL.info : null;
  const bannerLevelClass =
    currentBanner?.level === 'important'
      ? styles.bannerImportant
      : currentBanner?.level === 'warning'
        ? styles.bannerWarning
        : styles.bannerInfo;

  return (
    <>
      {currentBanner && (
        <div
          className={`${styles.bannerWrap} ${bannerLevelClass}`}
          role="region"
          aria-label="系统公告"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className={styles.bannerInner}>
            <div className={styles.bannerMain} onClick={() => setModalQueue([currentBanner])}>
              <NotificationOutlined style={{ color: 'var(--yolo-accent)', flexShrink: 0 }} />
              {levelInfo && (
                <Tag color={levelInfo.color} style={{ marginInlineEnd: 0, flexShrink: 0 }}>
                  {levelInfo.text}
                </Tag>
              )}
              <span className={styles.bannerText}>
                <strong>{currentBanner.title}</strong>
                {currentBanner.summary ? ` — ${currentBanner.summary}` : ''}
              </span>
            </div>

            <div className={styles.bannerActions}>
              {visibleBanners.length > 1 && (
                <>
                  <Button
                    type="text"
                    size="small"
                    icon={<LeftOutlined />}
                    aria-label="上一条公告"
                    onClick={() =>
                      setBannerIndex((i) => (i - 1 + visibleBanners.length) % visibleBanners.length)
                    }
                  />
                  <span
                    style={{
                      fontSize: 12,
                      color: 'var(--yolo-text-secondary)',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    {(bannerIndex % visibleBanners.length) + 1}/{visibleBanners.length}
                  </span>
                  <Button
                    type="text"
                    size="small"
                    icon={<RightOutlined />}
                    aria-label="下一条公告"
                    onClick={() => setBannerIndex((i) => (i + 1) % visibleBanners.length)}
                  />
                </>
              )}
              {userId && (
                <Button
                  type="link"
                  size="small"
                  style={{ paddingInline: 4, fontSize: 12 }}
                  onClick={() => navigate('/notify?tab=announcements')}
                >
                  全部
                </Button>
              )}
              <Button
                type="text"
                size="small"
                icon={<CloseOutlined />}
                aria-label="关闭本条公告"
                onClick={() => handleDismissCurrentBanner(String(currentBanner.id))}
              />
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(activeModal)}
        title={
          activeModal ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Tag color={(LEVEL_LABEL[activeModal.level] || LEVEL_LABEL.info)!.color}>
                {(LEVEL_LABEL[activeModal.level] || LEVEL_LABEL.info)!.text}
              </Tag>
              <span>{activeModal.title}</span>
              {modalQueue.length > 1 && (
                <Tag color="default" style={{ marginInlineStart: 4 }}>
                  还有 {modalQueue.length - 1} 条待读
                </Tag>
              )}
            </span>
          ) : null
        }
        onOk={() => void handleConfirmModal()}
        onCancel={() => void handleConfirmModal()}
        footer={[
          userId ? (
            <Button
              key="history"
              onClick={() => {
                void handleConfirmModal();
                navigate('/notify?tab=announcements');
              }}
            >
              查看历史公告
            </Button>
          ) : null,
          <Button key="ok" type="primary" onClick={() => void handleConfirmModal()}>
            {modalQueue.length > 1 ? '已知晓，查看下一条' : '我知道了'}
          </Button>
        ]}
        width={600}
        destroyOnHidden
      >
        {activeModal && (
          <>
            <div className={styles.modalMeta}>
              发布人：{activeModal.publisherName} · 发布时间：
              {activeModal.publishedAt
                ? dayjs(activeModal.publishedAt).format('YYYY-MM-DD HH:mm')
                : dayjs(activeModal.createdAt).format('YYYY-MM-DD HH:mm')}
            </div>
            <div className={styles.modalContent}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                {activeModal.content}
              </ReactMarkdown>
            </div>
          </>
        )}
      </Modal>
    </>
  );
};

export default memo(AnnouncementBar);
