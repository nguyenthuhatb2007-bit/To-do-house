import nodemailer from 'nodemailer';
import { env } from '../lib/env.js';
import { escapeHtml } from '../lib/utils.js';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  if (env.emailProvider === 'resend') {
    if (!env.resendApiKey) throw new Error('RESEND_API_KEY is not configured');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Resend API error (${res.status}): ${body}`);
    }
    return;
  }

  if (env.emailProvider === 'brevo') {
    if (!env.brevoApiKey) throw new Error('BREVO_API_KEY is not configured');
    const match = env.emailFrom.match(/^(.*)<(.+)>$/);
    const sender = match
      ? { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() }
      : { email: env.emailFrom };
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.brevoApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: payload.to }],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Brevo API error (${res.status}): ${body}`);
    }
    return;
  }

  if (env.emailProvider === 'gmail') {
    if (!env.gmailUser || !env.gmailAppPassword) {
      throw new Error('GMAIL_USER and GMAIL_APP_PASSWORD must be configured');
    }
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: env.gmailUser,
        pass: env.gmailAppPassword,
      },
    });
    await transporter.sendMail({
      from: env.emailFrom || env.gmailUser,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });
    return;
  }

  // Default: console preview for local development without SMTP credentials
  console.log('\n================ [EMAIL PREVIEW - CONSOLE] ================');
  console.log(`To:      ${payload.to}`);
  console.log(`Subject: ${payload.subject}`);
  console.log(`Text:\n${payload.text}`);
  console.log('===========================================================\n');
}

export function buildResetPasswordEmail(displayName: string, resetUrl: string): Omit<EmailPayload, 'to'> {
  const safeName = escapeHtml(displayName);
  const safeUrl = escapeHtml(resetUrl);
  return {
    subject: '[To-Do House] Yêu cầu đặt lại mật khẩu',
    text: `Xin chào ${displayName},\n\nMở liên kết sau để đặt lại mật khẩu (có hiệu lực 30 phút):\n${resetUrl}\n`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1e293b">
        <h2 style="color:#0f766e;margin-bottom:12px">Đặt lại mật khẩu cho ${safeName}</h2>
        <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu. Nhấn nút dưới đây để tạo mật khẩu mới:</p>
        <p style="margin:24px 0">
          <a href="${safeUrl}" style="background:#d97706;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">
            Đặt lại Mật khẩu
          </a>
        </p>
        <p style="font-size:13px;color:#64748b">Liên kết chỉ có hiệu lực trong 30 phút. Nếu bạn không yêu cầu, tài khoản của bạn vẫn an toàn.</p>
      </div>
    `,
  };
}

export interface AlertTaskItem {
  title: string;
  dueDateStr: string;
  isOverdue: boolean;
}

export function buildImportantTasksAlertEmail(params: {
  displayName: string;
  dailyTasks: AlertTaskItem[];
  weeklyTasks: AlertTaskItem[];
  appUrl: string;
}): Omit<EmailPayload, 'to'> {
  const safeName = escapeHtml(params.displayName);
  const safeAppUrl = escapeHtml(params.appUrl);

  const renderHtmlList = (items: AlertTaskItem[]) =>
    items
      .map(
        (t) =>
          `<li style="margin:6px 0">${escapeHtml(t.title)}${
            t.isOverdue
              ? ` <span style="color:#dc2626;font-weight:600">(Quá hạn: ${escapeHtml(t.dueDateStr)})</span>`
              : ''
          }</li>`,
      )
      .join('');

  const sectionsHtml: string[] = [];
  const sectionsText: string[] = [];

  if (params.dailyTasks.length > 0) {
    sectionsHtml.push(
      `<h3 style="color:#b91c1c;margin:16px 0 8px">★ Công việc quan trọng trong ngày (${params.dailyTasks.length})</h3><ul style="padding-left:20px">${renderHtmlList(params.dailyTasks)}</ul>`,
    );
    sectionsText.push(
      `[Việc quan trọng trong ngày]\n${params.dailyTasks
        .map((t) => `- ${t.title}${t.isOverdue ? ` (Quá hạn: ${t.dueDateStr})` : ''}`)
        .join('\n')}`,
    );
  }

  if (params.weeklyTasks.length > 0) {
    sectionsHtml.push(
      `<h3 style="color:#b45309;margin:16px 0 8px">★ Công việc quan trọng trong tuần — trước 2 ngày cuối tuần (${params.weeklyTasks.length})</h3><ul style="padding-left:20px">${renderHtmlList(params.weeklyTasks)}</ul>`,
    );
    sectionsText.push(
      `[Việc quan trọng trong tuần - trước cuối tuần]\n${params.weeklyTasks
        .map((t) => `- ${t.title}${t.isOverdue ? ` (Quá hạn: ${t.dueDateStr})` : ''}`)
        .join('\n')}`,
    );
  }

  const subject =
    params.weeklyTasks.length > 0
      ? '[To-Do House] Nhắc nhở việc quan trọng trong ngày & trước cuối tuần'
      : '[To-Do House] Nhắc nhở công việc quan trọng trong ngày chưa hoàn thành';

  return {
    subject,
    text: `Xin chào ${params.displayName},\n\nBạn còn các công việc quan trọng chưa hoàn thành:\n\n${sectionsText.join('\n\n')}\n\nMở ứng dụng: ${params.appUrl}\n`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;color:#1e293b">
        <h2 style="color:#0f766e;margin-bottom:8px">Xin chào ${safeName},</h2>
        <p>Đừng bỏ lỡ các công việc quan trọng dưới đây để nhận thưởng điểm & coin xây nhà nhé:</p>
        ${sectionsHtml.join('')}
        <p style="margin:24px 0">
          <a href="${safeAppUrl}" style="background:#0f766e;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">
            Mở To-Do House ngay
          </a>
        </p>
        <p style="font-size:12px;color:#64748b">Bạn có thể tắt thông báo email bất kỳ lúc nào trong trang Cài đặt tài khoản.</p>
      </div>
    `,
  };
}
