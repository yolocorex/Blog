/*
 * @Description: 个人中心顶部身份 Hero 卡片（头像上传、用户名/角色/签名/元信息与创作社交统计概览）
 */

import { memo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { Avatar, Tag, message } from 'antd';
import { CalendarOutlined, CameraOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateUser } from '@/store/modules/user';
import { setAccessToken } from '@/api/http';
import api from '@/api';
import SmartImage from '@/components/SmartImage';
import styles from '../index.module.scss';

const ProfileSidebar = ({
  withLoading
}: {
  withLoading: <T>(promise: Promise<T>) => Promise<T>;
}) => {
  const navigate = useNavigate();
  const {
    avatar,
    username,
    roleName,
    bio,
    email,
    createdAt,
    articleCount = 0,
    totalViews = 0,
    followingCount = 0,
    followerCount = 0
  } = useAppSelector((state) => state.userInfo);
  const dispatch = useAppDispatch();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (file.type && !allowedTypes.includes(file.type.toLowerCase())) {
      message.warning('头像仅支持 PNG / JPG / WEBP 格式图片');
      e.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      message.warning('头像大小不能超过 2MB');
      e.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);
    try {
      const res = await withLoading(api.userApi.updateAvatar(formData));
      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
      }

      if (res.data?.avatar) {
        dispatch(updateUser({ avatar: res.data.avatar }));
      }
    } catch {
      // HTTP 拦截器已统一提示错误，此处仅阻止未捕获 Promise 报错
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className={styles.headerCard}>
      <div className={styles.identityGroup}>
        <div
          className={styles.avatarBox}
          role="button"
          tabIndex={0}
          aria-label="点击更换头像"
          onClick={handleAvatarClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleAvatarClick();
            }
          }}
        >
          <div className={styles.avatarImage}>
            {avatar ? (
              <SmartImage src={avatar} shape="circle" width="100%" height="100%" alt="头像" />
            ) : (
              <Avatar
                size={76}
                icon={<UserOutlined />}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--yolo-accent)'
                }}
              />
            )}
          </div>

          <div className={styles.avatarCover}>
            <CameraOutlined style={{ fontSize: 16 }} />
            <span>更换头像</span>
          </div>

          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            ref={fileInputRef}
            style={{ display: 'none' }}
            onChange={(e) => void handleFileChange(e)}
          />
        </div>

        <div className={styles.identityMeta}>
          <div className={styles.nameRow}>
            <h1 className={styles.username}>{username}</h1>
            {roleName && (
              <Tag color="cyan" style={{ marginInlineEnd: 0, fontSize: 12, lineHeight: '20px' }}>
                {roleName}
              </Tag>
            )}
          </div>

          <div
            className={styles.bioText}
            title={bio || '还没有填写个性签名，可在下方基本信息中补充'}
          >
            {bio?.trim() || '还没有填写个性签名，可在下方基本信息中补充'}
          </div>

          <div className={styles.metaRow}>
            {email && (
              <span className={styles.metaItem} title={email}>
                <MailOutlined />
                <span>{email}</span>
              </span>
            )}
            {createdAt && (
              <span className={styles.metaItem}>
                <CalendarOutlined />
                <span>加入于 {dayjs(createdAt).format('YYYY年M月D日')}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={styles.statsGroup}>
        <div className={styles.statPill}>
          <span className={styles.statValue}>{articleCount.toLocaleString()}</span>
          <span className={styles.statLabel}>文章</span>
        </div>

        <div className={styles.statPill}>
          <span className={styles.statValue}>{totalViews.toLocaleString()}</span>
          <span className={styles.statLabel}>阅读</span>
        </div>

        <div
          className={`${styles.statPill} ${styles.statPillClickable}`}
          role="button"
          tabIndex={0}
          title="查看我的关注"
          onClick={() => navigate('/follows?tab=following')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/follows?tab=following');
            }
          }}
        >
          <span className={styles.statValue}>{followingCount.toLocaleString()}</span>
          <span className={styles.statLabel}>关注</span>
        </div>

        <div
          className={`${styles.statPill} ${styles.statPillClickable}`}
          role="button"
          tabIndex={0}
          title="查看我的粉丝"
          onClick={() => navigate('/follows?tab=followers')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/follows?tab=followers');
            }
          }}
        >
          <span className={styles.statValue}>{followerCount.toLocaleString()}</span>
          <span className={styles.statLabel}>粉丝</span>
        </div>
      </div>
    </div>
  );
};

export default memo(ProfileSidebar);
