/*
 * @Description: 个人中心页（宽幅双卡片布局：顶部身份 Hero 卡片 + 底部账号与安全设置工作区）
 */

import { Spin } from 'antd';
import ProfileSidebar from './ProfileSidebar';
import ProfileContent from './ProfileContent';
import { useLocalLoading } from '@/hooks/useLocalLoading';
import styles from './index.module.scss';

const Profile = () => {
  const [loading, withLoading] = useLocalLoading();

  return (
    <div className={styles.profilePage}>
      <Spin spinning={loading} wrapperClassName={styles.spinWrapper}>
        <ProfileSidebar withLoading={withLoading} />
        <ProfileContent withLoading={withLoading} />
      </Spin>
    </div>
  );
};

export default Profile;
