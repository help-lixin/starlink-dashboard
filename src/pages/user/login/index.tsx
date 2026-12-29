/**
 * 登录页。
 * 与旧版 LoginView.vue 行为等价：
 * - 验证码：<img src> 直连 passport（Cookie 会话绑定），点击刷新；
 * - 登录：POST /passport/login（参数走 query string，后端约定）；
 *   成功 → 保存 token → 拉取权限/路由 → 跳转 redirect || '/'；
 *   失败 → 提示后端 msg，刷新验证码；
 * - 默认填充 admin 账号（对齐旧版，内网管理后台场景）。
 */

import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { useIntl, useLocation } from '@umijs/max';
import { Button, Form, Input, message, Space, Typography } from 'antd';
import { createStyles } from 'antd-style';
import React, { useCallback, useEffect, useState } from 'react';
import { captchaUrl, login } from '@/services/auth';

const useStyles = createStyles(({ token }) => ({
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    overflow: 'auto',
    backgroundImage:
      "url('https://mdn.alipayobjects.com/yuyan_qk0oxh/afts/img/V-_oS6r-i7wAAAAAAAAAAAAAFl94AQBr')",
    backgroundSize: '100% 100%',
  },
  card: {
    margin: 'auto',
    padding: '36px 40px 28px',
    borderRadius: token.borderRadiusLG,
    background: token.colorBgContainer,
    boxShadow: token.boxShadowTertiary,
    width: 380,
  },
  captchaImg: {
    // 固定尺寸避免被 Space.Compact 挤压到看不见；原图等比完整缩放
    // 高度与 large 输入框（40px）对齐
    height: 40,
    width: 120,
    objectFit: 'contain',
    cursor: 'pointer',
    display: 'block',
    borderRadius: token.borderRadiusSM,
    background: token.colorFillQuaternary,
  },
}));

interface LoginForm {
  username: string;
  password: string;
  captcha: string;
}

const Login: React.FC = () => {
  const { styles } = useStyles();
  const intl = useIntl();
  const location = useLocation();
  const [form] = Form.useForm<LoginForm>();
  const [loading, setLoading] = useState(false);
  const [captchaSrc, setCaptchaSrc] = useState('');

  const refreshCaptcha = useCallback(() => setCaptchaSrc(captchaUrl()), []);
  useEffect(refreshCaptcha, [refreshCaptcha]);

  const redirect = new URLSearchParams(location.search).get('redirect') ?? '/';

  const handleSubmit = async (values: LoginForm): Promise<void> => {
    setLoading(true);
    try {
      const result = await login(values);
      if (result.ok) {
        message.success('登录成功');
        // 重新整页加载：让 render/getInitialState 重新拉取路由与权限（登录前无凭据，二者是空态）
        const target = decodeURIComponent(redirect);
        window.location.replace(target.startsWith('/') ? target : '/');
        return;
      }
      // msg 为空 = 拦截器已提示过真实原因（401/网络错误），不重复弹
      if (result.msg) message.error(result.msg);
      refreshCaptcha();
      form.resetFields(['captcha']);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <Typography.Title
          level={3}
          style={{ textAlign: 'center', marginBottom: 28 }}
        >
          宫神星管理系统
        </Typography.Title>
        <Form<LoginForm>
          form={form}
          initialValues={{ username: 'admin', password: '' }}
          onFinish={handleSubmit}
          size="large"
        >
          <Form.Item
            name="username"
            rules={[
              { required: true, message: '请输入用户名' },
              { min: 3, max: 50, message: '用户名的长度最小为3位,最大为50位' },
            ]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="用户名"
              autoComplete="username"
            />
          </Form.Item>
          <Form.Item
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="密码"
              autoComplete="current-password"
            />
          </Form.Item>
          <Form.Item
            name="captcha"
            rules={[{ required: true, message: '验证码是必填项' }]}
          >
            <Space.Compact block>
              <Input placeholder="验证码" maxLength={6} />
              <img
                src={captchaSrc}
                className={styles.captchaImg}
                alt={intl.formatMessage({
                  id: 'component.captcha',
                  defaultMessage: '验证码',
                })}
                title="点击刷新验证码"
                onClick={refreshCaptcha}
              />
            </Space.Compact>
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={loading}
              disabled={loading}
            >
              登入
            </Button>
          </Form.Item>
        </Form>
      </div>
    </div>
  );
};

export default Login;
