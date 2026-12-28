/*
 * @Description: 前台顶栏右侧操作区（响应式搜索、跨系统主题切换、触控友好的用户菜单与登录入口）
 */

import { memo, useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { App, Button, Avatar, Popover, Divider, Badge } from 'antd';
import {
  UserOutlined,
  SearchOutlined,
  LogoutOutlined,
  StarOutlined,
  TeamOutlined,
  LaptopOutlined,
  BellOutlined
} from '@ant-design/icons';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import SearchModal from '@/components/SearchModal';
import AuthModal from '@/components/AuthModal';
import { clearAuthSession } from '@/store/modules/user';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { useResponsive } from '@/hooks/useResponsive';
import api from '@/api';

const HeaderRight = () => {
  const { modal, message } = App.useApp();
  const { role, roleCode, userId, username, avatar } = useAppSelector((state) => state.userInfo);
  const { summary } = useAppSelector((state) => state.notification);
  const { isMobile } = useResponsive();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [openSearchModal, setOpenSearchModal] = useState(false);
  const [openAuthModal, setOpenAuthModal] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const canEnterAdmin =
    roleCode === 'super_admin' || roleCode === 'admin' || role === 1 || role === 2;

  useEffect(() => {
    setOpenSearchModal(false);
  }, [location.key]);

  const handleMenuClick = async (key: 'profile' | 'follows' | 'favorites' | 'admin' | 'logout') => {
    setPopoverOpen(false);
    if (key === 'logout') {
      const confirmModal = modal.confirm({
        title: '系统提示',
        content: '您确定要退出当前账号吗？',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          try {
            const res = await api.userApi.logout();
            if (res.code === '200') {
              message.success(res.message || '已安全退出登录');
            }
          } catch (err) {
            // 若后端先推 WS LOGOUT 触发清理导致 logout 请求被中止，同样提示已安全退出
            if ((err as { canceled?: boolean } | null)?.canceled) {
              message.success('已安全退出登录');
            }
          } finally {
            confirmModal.destroy();
            navigate('/', { replace: true });
            clearAuthSession(dispatch, { broadcast: true });
          }
        },
        onCancel() {}
      });
    } else if (key === 'profile') {
      navigate('/profile');
    } else if (key === 'follows') {
      navigate('/follows?tab=following');
    } else if (key === 'favorites') {
      navigate('/favorites');
    } else if (key === 'admin') {
      navigate('/admin');
    }
  };

  const content = (
    <div className="panel-content">
      <div className="panel-name">
        <strong>{username}</strong>
      </div>

      <Divider style={{ margin: '8px 0' }} />

      <div className="panel-menu__content">
        <div className="panel-menu__item" onClick={() => void handleMenuClick('profile')}>
          <UserOutlined />
          <span>个人中心</span>
        </div>

        <div className="panel-menu__item" onClick={() => void handleMenuClick('follows')}>
          <TeamOutlined />
          <span>我的关注</span>
        </div>

        <div className="panel-menu__item" onClick={() => void handleMenuClick('favorites')}>
          <StarOutlined />
          <span>我的收藏</span>
        </div>

        {canEnterAdmin && (
          <div className="panel-menu__item" onClick={() => void handleMenuClick('admin')}>
            <LaptopOutlined />
            <span>后台管理</span>
          </div>
        )}

        <div className="panel-menu__item" onClick={() => void handleMenuClick('logout')}>
          <LogoutOutlined />
          <span>退出登录</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="header-right">
      <Button
        className="header-search-wide"
        icon={<SearchOutlined />}
        onClick={() => setOpenSearchModal(true)}
      >
        搜索文章...
      </Button>

      <Button
        className="header-search-compact"
        aria-label="搜索文章"
        icon={<SearchOutlined />}
        onClick={() => setOpenSearchModal(true)}
      />

      {openSearchModal && (
        <SearchModal open={openSearchModal} handleCancel={() => setOpenSearchModal(false)} />
      )}

      <ThemeSwitcher />

      {userId && (
        <Badge count={summary.totalUnread} size="small" overflowCount={99}>
          <button
            type="button"
            className="yolo-header-icon-btn"
            aria-label="站内消息通知"
            onClick={() => navigate('/notify')}
          >
            <BellOutlined className={summary.totalUnread > 0 ? 'has-unread' : ''} />
          </button>
        </Badge>
      )}

      {userId ? (
        <Popover
          content={content}
          open={popoverOpen}
          onOpenChange={setPopoverOpen}
          trigger={['hover', 'click']}
          placement="bottomRight"
          classNames={{ root: 'user-popover-panel' }}
          getPopupContainer={() => document.body}
        >
          {avatar ? (
            <img src={avatar} alt={username} className="client-header-avatar" />
          ) : (
            <Avatar size={34} icon={<UserOutlined />} />
          )}
        </Popover>
      ) : (
        <Button
          type="primary"
          size={isMobile ? 'small' : 'middle'}
          onClick={() => setOpenAuthModal(true)}
          id="auth-button"
        >
          {isMobile ? '登录' : '登录 / 注册'}
        </Button>
      )}

      {openAuthModal && (
        <AuthModal open={openAuthModal} handleCancel={() => setOpenAuthModal(false)} />
      )}
    </div>
  );
};

export default memo(HeaderRight);
