/*
 * @Description: 个人中心底部账号与安全设置工作区（Segmented 切换：基本信息 / 修改密码 / 更换邮箱）
 */

import { memo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Segmented, message } from 'antd';
import { LockOutlined, MailOutlined, ProfileOutlined } from '@ant-design/icons';
import type { userProfileFormValues, ChangePasswordProps, ChangeEmailProps } from '../types';
import BaseInfo from './BaseInfo';
import ChangePassword from './ChangePassword';
import ChangeEmail from './ChangeEmail';
import { useAppDispatch } from '@/store/hooks';
import { updateUser, clearAuthSession } from '@/store/modules/user';
import { setAccessToken } from '@/api/http';
import api from '@/api';
import styles from '../index.module.scss';

type SettingSection = 'base' | 'password' | 'email';

const SECTION_META: Record<SettingSection, { title: string; desc: string }> = {
  base: {
    title: '基本资料',
    desc: '完善你的公开展示信息与代码主页链接，修改后将同步更新至首页个人名片与评论区卡片'
  },
  password: {
    title: '登录密码',
    desc: '建议定期更新高强度密码以保障账号安全；密码传输全程采用 RSA-OAEP-256 加密'
  },
  email: {
    title: '绑定邮箱',
    desc: '绑定邮箱用于账号安全校验与找回密码，更换前需验证当前密码与新邮箱验证码'
  }
};

const ProfileContent = ({
  withLoading
}: {
  withLoading: <T>(promise: Promise<T>) => Promise<T>;
}) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [section, setSection] = useState<SettingSection>('base');

  const saveBaseInfo = async (values: userProfileFormValues) => {
    const res = await withLoading(api.userApi.updateMyProfile(values));
    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    message.success(res.message);
    dispatch(updateUser(values));
  };

  const saveChangePassword: ChangePasswordProps['handleSubmit'] = async (values, cb) => {
    const res = await withLoading(api.userApi.updatePassword(values));
    message.success(res.message);
    cb();
    clearAuthSession(dispatch, { broadcast: true });
    navigate('/', { replace: true });
  };

  const saveChangeEmail: ChangeEmailProps['handleSubmit'] = async (values, cb) => {
    const res = await withLoading(api.userApi.updateEmail(values));
    message.success(res.message);
    cb();
    dispatch(updateUser({ email: values.email }));
  };

  const currentMeta = SECTION_META[section];

  return (
    <div className={styles.contentCard}>
      <div className={styles.toolbar}>
        <Segmented<SettingSection>
          value={section}
          onChange={setSection}
          options={[
            { label: '基本信息', value: 'base', icon: <ProfileOutlined /> },
            { label: '修改密码', value: 'password', icon: <LockOutlined /> },
            { label: '更换邮箱', value: 'email', icon: <MailOutlined /> }
          ]}
        />
      </div>

      <div className={styles.sectionHeading}>
        <h2 className={styles.sectionTitle}>{currentMeta.title}</h2>
        <div className={styles.sectionDesc}>{currentMeta.desc}</div>
      </div>

      {section === 'base' && <BaseInfo handleSubmit={saveBaseInfo} />}
      {section === 'password' && <ChangePassword handleSubmit={saveChangePassword} />}
      {section === 'email' && <ChangeEmail handleSubmit={saveChangeEmail} />}
    </div>
  );
};

export default memo(ProfileContent);
