/*
 * @Description: 个人中心修改密码表单（统一垂直大尺寸表单与安全提示）
 */

import { Alert, Button, Form, Input, Space } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import type { ChangePasswordFormValues, ChangePasswordProps } from '../types';
import styles from '../index.module.scss';

const ChangePassword = ({ handleSubmit }: ChangePasswordProps) => {
  const [form] = Form.useForm<ChangePasswordFormValues>();

  const onFinish = (values: ChangePasswordFormValues) => {
    const { oldPassword, newPassword } = values;
    handleSubmit({ oldPassword, newPassword }, () => form.resetFields());
  };

  return (
    <div className={styles.securityFormWrap}>
      <Alert
        className={styles.securityNotice}
        type="info"
        showIcon
        message="密码修改成功后，系统将自动注销当前及所有已登录设备会话，请使用新密码重新登录。"
      />

      <Form form={form} onFinish={onFinish} layout="vertical" clearOnDestroy>
        <Form.Item
          name="oldPassword"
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
            placeholder="请输入当前密码"
          />
        </Form.Item>

        <Form.Item
          name="newPassword"
          label="新密码"
          rules={[
            { required: true, message: '请输入新密码' },
            {
              pattern: /^[a-zA-Z0-9!@#*,]{6,16}$/,
              message: '密码由字母、数字或特殊字符“!@#*,”组成，长度 6-16 位'
            }
          ]}
        >
          <Input.Password
            size="large"
            prefix={<LockOutlined />}
            allowClear
            placeholder="请输入新密码（6-16 位字母、数字或 !@#*,）"
          />
        </Form.Item>

        <Form.Item
          name="confirmPassword"
          label="确认新密码"
          rules={[
            { required: true, message: '请再次输入新密码' },
            {
              pattern: /^[a-zA-Z0-9!@#*,]{6,16}$/,
              message: '密码由字母、数字或特殊字符“!@#*,”组成，长度 6-16 位'
            },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('newPassword') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error('两次密码输入不一致'));
              }
            })
          ]}
        >
          <Input.Password
            size="large"
            prefix={<LockOutlined />}
            allowClear
            placeholder="请再次确认新密码"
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

export default ChangePassword;
