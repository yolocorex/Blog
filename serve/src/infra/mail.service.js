/*
 * @Description: 邮件发送基础设施服务（验证码邮件模板构建与 SMTP 传输管理）
 */
const nodemailer = require('nodemailer');

/**
 * 根据业务场景构建邮箱验证码邮件主题与 HTML 模板
 *
 * @param {string} to 收件人邮箱
 * @param {string} code 6 位随机验证码
 * @param {'register' | 'reset' | 'update'} type 验证码业务场景
 * @returns {{ from: string, to: string, subject: string, html: string }} 邮件配置项
 */
function buildVerificationMailOption(to, code, type) {
  const { USER_EMAIL, EMAIL_CODE_EXPIRE = '5' } = process.env;
  const baseOption = {
    from: USER_EMAIL,
    to
  };

  if (type === 'register') {
    return {
      ...baseOption,
      subject: "[yolo's blog] 注册邮箱验证码",
      html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
        <h2 style="color: #409EFF;">欢迎注册 yolo's blog</h2>
        <p>您好！感谢您注册 yolo's blog。</p>
        <p>您的注册验证码是：
          <span style="color: #409EFF; font-size: 18px; font-weight: bold;">${code}</span>
        </p>
        <p>该验证码 <strong>${EMAIL_CODE_EXPIRE} 分钟</strong> 内有效，请尽快完成验证。</p>
        <p>如果这不是您本人的操作，请忽略此邮件。</p>
      </div>`
    };
  }

  if (type === 'reset') {
    return {
      ...baseOption,
      subject: "[yolo's blog] 重置密码邮箱验证码",
      html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
        <h2 style="color: #409EFF;">重置密码请求</h2>
        <p>您好！我们收到了您在 yolo's blog 上的密码重置请求。</p>
        <p>您的验证码是：
          <span style="color: #E74C3C; font-size: 18px; font-weight: bold;">${code}</span>
        </p>
        <p>该验证码 <strong>${EMAIL_CODE_EXPIRE} 分钟</strong> 内有效。</p>
        <p>如果这不是您本人发起的操作，请忽略此邮件，您的账号仍然安全。</p>
      </div>`
    };
  }

  return {
    ...baseOption,
    subject: "[yolo's blog] 邮箱验证码",
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
      <p>验证码：
        <span style="color: #409EFF; font-size: 18px; font-weight: bold;">${code}</span>
      </p>
      <p>该验证码 <strong>${EMAIL_CODE_EXPIRE} 分钟</strong> 内有效。</p>
      <p>如果这不是您本人的操作，请忽略此邮件。</p>
    </div>`
  };
}

/**
 * 创建 SMTP 发送器与验证码邮件载荷（兼容既有 sendEmailConfig 调用签名）
 *
 * @param {string} email 收件人邮箱
 * @param {string} code 6 位随机验证码
 * @param {'register' | 'reset' | 'update'} type 验证码业务场景
 * @returns {Promise<{ transporter: import('nodemailer').Transporter, option: object }>} 发送器与邮件配置
 */
async function sendEmailConfig(email, code, type) {
  const {
    USER_EMAIL,
    USER_EMAIL_PASS,
    SMTP_HOST = 'smtp.qq.com',
    SMTP_PORT = '25',
    SMTP_SECURE = 'false'
  } = process.env;

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 25,
    secure: SMTP_SECURE === 'true',
    auth: {
      user: USER_EMAIL,
      pass: USER_EMAIL_PASS
    }
  });

  const option = buildVerificationMailOption(email, code, type);
  return { transporter, option };
}

/**
 * 发送邮箱验证码并确保在 finally 中关闭 SMTP 连接池释放句柄
 *
 * @param {string} email 收件人邮箱
 * @param {string} code 6 位验证码
 * @param {'register' | 'reset' | 'update'} type 业务场景
 * @returns {Promise<void>}
 */
async function sendVerificationEmail(email, code, type) {
  const { transporter, option } = await sendEmailConfig(email, code, type);
  try {
    await transporter.sendMail(option);
  } finally {
    transporter.close();
  }
}

module.exports = {
  buildVerificationMailOption,
  sendEmailConfig,
  sendVerificationEmail
};
