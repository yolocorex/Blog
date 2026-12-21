/*
 * @Description: 个人中心基本信息设置（双列栅格布局：用户名、绑定邮箱、个性签名与 GitHub / Gitee 主页）
 */

import { useEffect } from 'react';
import { Button, Form, Input, Space, message } from 'antd';
import { GithubOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import GiteeIcon from '@/components/Icons/GiteeIcon';
import { useAppSelector } from '@/store/hooks';
import type { BaseInfoProps, userProfileFormValues } from '../types';
import styles from '../index.module.scss';

const HTTP_URL_REGEX = /^https?:\/\/.+/i;

const BaseInfo = ({ handleSubmit }: BaseInfoProps) => {
  const [form] = Form.useForm<userProfileFormValues>();
  const { username, email, bio, githubUrl, giteeUrl } = useAppSelector((state) => state.userInfo);

  useEffect(() => {
    form.setFieldsValue({
      username: username || '',
      bio: bio || '',
      githubUrl: githubUrl || '',
      giteeUrl: giteeUrl || ''
    });
  }, [form, username, bio, githubUrl, giteeUrl]);

  const handleFinish = async (values: userProfileFormValues) => {
    const nextUsername = (values.username || '').trim();
    const nextBio = (values.bio || '').trim();
    const nextGithub = (values.githubUrl || '').trim();
    const nextGitee = (values.giteeUrl || '').trim();

    if (
      nextUsername === (username || '') &&
      nextBio === (bio || '') &&
      nextGithub === (githubUrl || '') &&
      nextGitee === (giteeUrl || '')
    ) {
      message.warning('无修改项');
      return;
    }

    await handleSubmit({
      username: nextUsername,
      bio: nextBio,
      githubUrl: nextGithub,
      giteeUrl: nextGitee
    });
  };

  const handleReset = () => {
    form.setFieldsValue({
      username: username || '',
      bio: bio || '',
      githubUrl: githubUrl || '',
      giteeUrl: giteeUrl || ''
    });
  };

  return (
    <Form form={form} layout="vertical" onFinish={(v) => void handleFinish(v)}>
      <div className={styles.formGrid}>
        <Form.Item
          label="用户名"
          name="username"
          rules={[
            { required: true, message: '请输入用户名' },
            {
              pattern: /^[\u4e00-\u9fa5a-zA-Z0-9-_]{4,16}$/,
              message: '用户名由中文、字母、横杠和下划线组成，长度 4-16 位'
            }
          ]}
        >
          <Input size="large" prefix={<UserOutlined />} maxLength={16} placeholder="请输入用户名" />
        </Form.Item>

        <Form.Item label="当前绑定邮箱（如需更换请切换至「更换邮箱」）">
          <Input size="large" prefix={<MailOutlined />} value={email} disabled />
        </Form.Item>

        <Form.Item
          className={styles.fullWidthItem}
          label="个性签名"
          name="bio"
          rules={[{ max: 255, message: '个性签名最多 255 个字符' }]}
        >
          <Input.TextArea
            rows={3}
            maxLength={255}
            showCount
            placeholder="写一句个性签名，将展示在首页你的个人名片中..."
          />
        </Form.Item>

        <Form.Item
          label="GitHub 主页地址"
          name="githubUrl"
          rules={[
            {
              validator: (_, value) => {
                if (!value || !String(value).trim()) return Promise.resolve();
                return HTTP_URL_REGEX.test(String(value).trim())
                  ? Promise.resolve()
                  : Promise.reject(new Error('请输入以 http:// 或 https:// 开头的有效链接'));
              }
            }
          ]}
        >
          <Input
            size="large"
            prefix={<GithubOutlined />}
            maxLength={255}
            allowClear
            placeholder="例如：https://github.com/yourname"
          />
        </Form.Item>

        <Form.Item
          label="Gitee 主页地址"
          name="giteeUrl"
          rules={[
            {
              validator: (_, value) => {
                if (!value || !String(value).trim()) return Promise.resolve();
                return HTTP_URL_REGEX.test(String(value).trim())
                  ? Promise.resolve()
                  : Promise.reject(new Error('请输入以 http:// 或 https:// 开头的有效链接'));
              }
            }
          ]}
        >
          <Input
            size="large"
            prefix={<GiteeIcon />}
            maxLength={255}
            allowClear
            placeholder="例如：https://gitee.com/yourname"
          />
        </Form.Item>
      </div>

      <Form.Item className={styles.formActions}>
        <Space size={12}>
          <Button type="primary" size="large" htmlType="submit">
            保存修改
          </Button>
          <Button size="large" onClick={handleReset}>
            重置
          </Button>
        </Space>
      </Form.Item>
    </Form>
  );
};

export default BaseInfo;
