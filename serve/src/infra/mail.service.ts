/**
 * @fileoverview SMTP 邮箱验证码发送基础设施服务（带连接池句柄自动回收）
 */
import { Injectable } from '@nestjs/common';
import nodemailer, { type SendMailOptions, type Transporter } from 'nodemailer';

export type VerificationMailScene = 'register' | 'reset' | 'update';

/**
 * 根据业务场景构建邮箱验证码 HTML 邮件内容
 */
export function buildVerificationMailOption(
  to: string,
  code: string,
  type: VerificationMailScene
): SendMailOptions {
  const from = process.env.USER_EMAIL || '';
  const expireMinutes = process.env.EMAIL_CODE_EXPIRE || '5';

  if (type === 'register') {
    return {
      from,
      to,
      subject: "[yolo's blog] 注册邮箱验证码",
      html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
        <h2 style="color: #409EFF;">欢迎注册 yolo's blog</h2>
        <p>您好！感谢您注册 yolo's blog。</p>
        <p>您的注册验证码是：
          <span style="color: #409EFF; font-size: 18px; font-weight: bold;">${code}</span>
        </p>
        <p>该验证码 <strong>${expireMinutes} 分钟</strong> 内有效，请尽快完成验证。</p>
        <p>如果这不是您本人的操作，请忽略此邮件。</p>
      </div>`
    };
  }

  if (type === 'reset') {
    return {
      from,
      to,
      subject: "[yolo's blog] 重置密码邮箱验证码",
      html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
        <h2 style="color: #409EFF;">重置密码请求</h2>
        <p>您好！我们收到了您在 yolo's blog 上的密码重置请求。</p>
        <p>您的验证码是：
          <span style="color: #E74C3C; font-size: 18px; font-weight: bold;">${code}</span>
        </p>
        <p>该验证码 <strong>${expireMinutes} 分钟</strong> 内有效。</p>
        <p>如果这不是您本人发起的操作，请忽略此邮件，您的账号仍然安全。</p>
      </div>`
    };
  }

  return {
    from,
    to,
    subject: "[yolo's blog] 邮箱验证码",
    html: `<div style="font-family: Arial, sans-serif; line-height: 1.8;">
      <p>验证码：
        <span style="color: #409EFF; font-size: 18px; font-weight: bold;">${code}</span>
      </p>
      <p>该验证码 <strong>${expireMinutes} 分钟</strong> 内有效。</p>
      <p>如果这不是您本人的操作，请忽略此邮件。</p>
    </div>`
  };
}

@Injectable()
export class MailService {
  /**
   * 构造 Nodemailer SMTP 发送器与邮件载荷
   */
  public createMailTransport(
    email: string,
    code: string,
    type: VerificationMailScene
  ): { transporter: Transporter; option: SendMailOptions } {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.qq.com',
      port: Number(process.env.SMTP_PORT) || 25,
      secure: process.env.SMTP_SECURE === 'true',
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: process.env.USER_EMAIL || '',
        pass: process.env.USER_EMAIL_PASS || ''
      }
    });

    const option = buildVerificationMailOption(email, code, type);
    return { transporter, option };
  }

  /**
   * 发送邮箱验证码并在 `finally` 中显式关闭 SMTP 连接句柄（重要：必须在数据库事务外部调用）
   */
  public async sendVerificationEmail(
    email: string,
    code: string,
    type: VerificationMailScene
  ): Promise<void> {
    const { transporter, option } = this.createMailTransport(email, code, type);
    try {
      await transporter.sendMail(option);
    } finally {
      transporter.close();
    }
  }
}
