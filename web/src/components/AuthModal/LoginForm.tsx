/*
 * @Description: 登录表单（支持用户名/邮箱登录、防暴力破解安全提醒与账号锁定清晰反馈）
 */
import { memo, useEffect, useState } from 'react';
import { Alert, Form, Input, Button, Flex, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';

import api from '@/api';
import { setAccessToken } from '@/api/http';
import { setPhase } from '@/store/modules/user';
import { useAppDispatch } from '@/store/hooks';

interface LoginProps {
  closeModal: () => void;
  onSwitchRegister: () => void;
  onSwitchReset: () => void;
}

interface FormValues {
  account: string;
  password: string;
}

interface SecurityAlertState {
  type: 'warning' | 'error';
  message: string;
}

const LoginForm = ({ closeModal, onSwitchRegister, onSwitchReset }: LoginProps) => {
  const [form] = Form.useForm();
  const dispatch = useAppDispatch();
  const [submitting, setSubmitting] = useState(false);
  const [securityAlert, setSecurityAlert] = useState<SecurityAlertState | null>(null);

  useEffect(() => {
    return () => {
      form.resetFields();
    };
  }, [form]);

  const handleLogin = async (values: FormValues) => {
    const { account, password } = values;
    const params = {
      password
    };
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account)) {
      Object.assign(params, { email: account });
    } else {
      Object.assign(params, { username: account });
    }

    setSubmitting(true);
    setSecurityAlert(null);
    try {
      const res = await api.userApi.login(params);
      if (res.data?.accessToken) {
        setAccessToken(res.data.accessToken);
      }
      dispatch(setPhase({ phase: 'initializing' }));
      message.success(res.message);
      closeModal();
    } catch (err) {
      const errObj = err as {
        response?: { data?: { message?: string } };
        message?: string;
      } | null;
      const errMsg = errObj?.response?.data?.message || errObj?.message || '';
      if (errMsg) {
        const isLockedOrBlocked =
          errMsg.includes('锁定') || errMsg.includes('封禁') || errMsg.includes('异常尝试过多');
        setSecurityAlert({
          type: isLockedOrBlocked ? 'error' : 'warning',
          message: errMsg
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {securityAlert && (
        <Alert
          type={securityAlert.type}
          showIcon
          message={securityAlert.message}
          style={{ marginBottom: 14 }}
        />
      )}

      <Form
        name="login"
        form={form}
        initialValues={{ remember: true }}
        onValuesChange={() => {
          if (securityAlert) setSecurityAlert(null);
        }}
        onFinish={(vals) => void handleLogin(vals)}
      >
        <Form.Item name="account" rules={[{ required: true, message: '请输入用户名/邮箱' }]}>
          <Input size="large" placeholder="用户名/邮箱" prefix={<UserOutlined />} />
        </Form.Item>

        <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
          <Input.Password size="large" placeholder="密码" prefix={<LockOutlined />} />
        </Form.Item>

        <Form.Item style={{ marginBottom: '0.25rem' }}>
          <Button block type="primary" htmlType="submit" loading={submitting}>
            登录
          </Button>
        </Form.Item>

        <Form.Item style={{ marginBottom: '0.25rem' }}>
          <Flex justify="space-between" align="center">
            <Button type="link" style={{ padding: 0 }} onClick={onSwitchRegister}>
              没有账号？立即注册
            </Button>
            <Button type="link" style={{ padding: 0 }} onClick={onSwitchReset}>
              忘记密码
            </Button>
          </Flex>
        </Form.Item>
      </Form>
    </>
  );
};

export default memo(LoginForm);
