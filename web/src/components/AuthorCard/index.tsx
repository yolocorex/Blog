/*
 * @Description: 首页右侧当前登录用户名片卡片（极光点阵顶栏、发光头像环与呼吸在线点、创作/阅读/粉丝统计、GitHub/Gitee 与等宽统一编辑资料/站内私信按钮）
 */

import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, Tooltip } from 'antd';
import {
  EditOutlined,
  GithubOutlined,
  LoginOutlined,
  MessageOutlined,
  UserOutlined
} from '@ant-design/icons';
import GiteeIcon from '@/components/Icons/GiteeIcon';
import { useAppSelector } from '@/store/hooks';

const AuthorCard = () => {
  const navigate = useNavigate();
  const {
    userId,
    username,
    avatar,
    bio,
    githubUrl,
    giteeUrl,
    articleCount = 0,
    totalViews = 0,
    followerCount = 0
  } = useAppSelector((state) => state.userInfo);

  const handleOpenAuth = () => {
    document.getElementById('auth-button')?.click();
  };

  if (!userId) {
    return (
      <div className="author-info author-info--editorial">
        <div className="author-banner" aria-hidden="true" />
        <div className="author-avatar author-avatar--ring">
          <Avatar size={68} icon={<UserOutlined />} style={{ background: 'var(--yolo-accent)' }} />
        </div>
        <div className="author-name-row">
          <span className="author-name">欢迎来到弗弥社区</span>
        </div>
        <div className="personal-signature">登录后可展示个人名片、发布文章、关注作者与站内私信</div>
        <div className="author-guest-action">
          <Button
            type="primary"
            size="middle"
            shape="round"
            icon={<LoginOutlined />}
            onClick={handleOpenAuth}
          >
            立即登录 / 注册
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="author-info author-info--editorial">
      <div className="author-banner" aria-hidden="true" />
      <div className="author-avatar author-avatar--ring">
        {avatar ? (
          <img src={avatar} alt={`${username}头像`} />
        ) : (
          <Avatar size={68} icon={<UserOutlined />} style={{ background: 'var(--yolo-accent)' }} />
        )}
        <span className="author-status-dot" title="当前在线" />
      </div>

      <div className="author-name-row">
        <span className="author-name">{username}</span>
      </div>

      <div className="personal-signature">
        {bio?.trim() || '还没有填写个性签名，点击下方去完善吧'}
      </div>

      {/* 用户核心指标：发布文章数 / 累计阅读数 / 粉丝数 */}
      <div className="author-stats-grid" aria-label="创作与粉丝统计">
        <div className="author-stat-cell">
          <span className="author-stat-value">{articleCount.toLocaleString()}</span>
          <span className="author-stat-label">文章</span>
        </div>
        <div className="author-stat-cell">
          <span className="author-stat-value">{totalViews.toLocaleString()}</span>
          <span className="author-stat-label">阅读</span>
        </div>
        <div
          className="author-stat-cell author-stat-cell--clickable"
          role="button"
          tabIndex={0}
          title="查看粉丝与关注列表"
          onClick={() => navigate('/follows?tab=followers')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate('/follows?tab=followers');
            }
          }}
        >
          <span className="author-stat-value">{followerCount.toLocaleString()}</span>
          <span className="author-stat-label">粉丝</span>
        </div>
      </div>

      {(githubUrl || giteeUrl) && (
        <div className="author-social-icons">
          {githubUrl && (
            <Tooltip title={`GitHub: ${githubUrl}`}>
              <a
                className="author-social-btn"
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub 主页"
              >
                <GithubOutlined />
                <span>GitHub</span>
              </a>
            </Tooltip>
          )}
          {giteeUrl && (
            <Tooltip title={`Gitee: ${giteeUrl}`}>
              <a
                className="author-social-btn"
                href={giteeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Gitee 主页"
              >
                <GiteeIcon />
                <span>Gitee</span>
              </a>
            </Tooltip>
          )}
        </div>
      )}

      <div className="author-quick-actions">
        <button type="button" className="author-action-btn" onClick={() => navigate('/profile')}>
          <EditOutlined />
          <span>编辑资料</span>
        </button>
        <button
          type="button"
          className="author-action-btn"
          onClick={() => navigate('/notify?tab=dm')}
        >
          <MessageOutlined />
          <span>站内私信</span>
        </button>
      </div>
    </div>
  );
};

export default memo(AuthorCard);
