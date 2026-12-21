/*
 * @Description: 个人中心更换邮箱表单（统一垂直大尺寸表单与验证码倒计时）
 */

import { useEffect, useState } from 'react';
import { Button, Form, Input, Space, message } from 'antd';
import { LockOutlined, MailOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import type { ChangeEmailProps, ChangeEmailFormValues } from '../types';
import api from '@/api';
import styles from '../index.module.scss';

const ChangeEmail = ({ handleSubmit }: ChangeEmailProps) => {
  const [form] = Form.useForm<ChangeEmailFormValues>();
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const sendCode = async () => {
    await form.validateFields(['email']);
    const res = await api.userApi.sendEmailCode({
      email: form.getFieldValue('email'),
      type: 'update'
    });
    message.success(res.message);
    setCountdown(60);
  };

  const onFinish = (values: ChangeEmailFormValues) => {
    handleSubmit(values, () => form.resetFields());
  };

  return (
    <div className={styles.securityFormWrap}>
      <Form form={form} onFinish={onFinish} layout="vertical" clearOnDestroy>
        <Form.Item
          name="password"
          label="当前密码"
          rules={[
            { required: true, message: '请输入当前密码' },
            { min: 6, message: '密码至少为 6 个字符' }
          ]}
        >
          <Input.Password
            size="large"
            prefix={<LockOutlined />}
            allowClear
            placeholder="请输入当前登录密码以验证身份"
          />
        </Form.Item>

        <Form.Item
          name="email"
          label="新邮箱地址"
          rules={[
            { required: true, message: '请输入新邮箱' },
            { type: 'email', message: '邮箱格式不正确' }
          ]}
        >
          <Input
            size="large"
            prefix={<MailOutlined />}
            allowClear
            placeholder="请输入需要绑定的新邮箱地址"
          />
        </Form.Item>

        <Form.Item
          name="code"
          label="邮箱验证码"
          rules={[{ required: true, message: '请输入邮箱验证码' }]}
        >
          <Input
            size="large"
            prefix={<SafetyCertificateOutlined />}
            placeholder="请输入 6 位邮箱验证码"
            suffix={
              <Button
                type="link"
                size="small"
                disabled={countdown > 0}
                onClick={() => void sendCode()}
              >
                {countdown > 0 ? `${countdown}s 后重发` : '发送验证码'}
              </Button>
            }
          />
        </Form.Item>

        <Form.Item className={styles.formActions}>
          <Space size={12}>
            <Button type="primary" size="large" htmlType="submit">
              保存修改
            </Button>
            <Button size="large" onClick={() => form.resetFields()}>
              重置
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </div>
  );
};

export default ChangeEmail;
