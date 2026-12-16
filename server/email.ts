import nodemailer from 'nodemailer';
import { AppError } from './security.ts';

function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user).trim();

  return { host, port, user, pass, from };
}

export function isEmailConfigured(): boolean {
  const { user, pass } = getSmtpConfig();
  return Boolean(user && pass);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetCodeEmail(params: {
  toEmail: string;
  fullName: string;
  code: string;
  lang?: 'so' | 'en';
}): Promise<void> {
  const { host, port, user, pass, from } = getSmtpConfig();

  if (!user || !pass) {
    throw new AppError(
      'Email delivery (SMTP_USER / SMTP_PASS) is not configured on the server. Configure Gmail SMTP credentials in Secrets / .env to send reset codes.',
      503,
      'EMAIL_NOT_CONFIGURED'
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
  });

  const isSomali = params.lang !== 'en';
  const subject = isSomali
    ? 'Halbeeg Cargo — Koodka Dib-u-dejinta Furaha Sirta ah'
    : 'Halbeeg Cargo — Password Reset Verification Code';

  const safeName = escapeHtml(params.fullName || 'User');
  const safeCode = escapeHtml(params.code);

  const text = isSomali
    ? `Salaan ${params.fullName || ''},\n\nKoodkaaga xaqiijinta ee beddelka furaha sirta ah ee Halbeeg Cargo waa: ${params.code}\n\nKoodkani wuxuu shaqaynayaa 15 daqiiqo oo keliya. Haddii aadan adigu codsan, fadlan iska dhaaf fariintan.`
    : `Hello ${params.fullName || ''},\n\nYour Halbeeg Cargo password reset verification code is: ${params.code}\n\nThis code expires in 15 minutes. If you did not request this, you can safely ignore this email.`;

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="background: #064E3B; color: #ffffff; padding: 16px 20px; border-radius: 12px; margin-bottom: 20px;">
        <div style="font-size: 18px; font-weight: 700; letter-spacing: 0.08em;">HALBEEG <span style="color: #FBBF24;">CARGO</span></div>
      </div>
      <p style="color: #0f172a; font-size: 15px; margin: 0 0 12px;">${isSomali ? `Salaan ${safeName},` : `Hello ${safeName},`}</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
        ${
          isSomali
            ? 'Isticmaal koodkan hoose si aad u xaqiijiso Gmail-kaaga oo aad u samaysato furaha sirta ah ee cusub:'
            : 'Use the verification code below to verify your email and set a new password:'
        }
      </p>
      <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
        <div style="font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 0.28em; color: #064E3B;">${safeCode}</div>
      </div>
      <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 0;">
        ${
          isSomali
            ? 'Koodkani wuxuu dhacayaa 15 daqiiqo kadib. Cidna ha la wadaagin koodkan.'
            : 'This code expires in 15 minutes. Do not share this code with anyone.'
        }
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Halbeeg Cargo" <${from}>`,
      to: params.toEmail,
      subject,
      text,
      html,
    });
  } catch (err) {
    console.error('[SMTP Send Error]', err);
    throw new AppError(
      'Failed to send verification code email. Verify SMTP_USER, SMTP_PASS (Gmail App Password), and SMTP settings.',
      502,
      'EMAIL_SEND_FAILED'
    );
  }
}
