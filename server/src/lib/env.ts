import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

function getRequired(name: string, devFallback: string): string {
  const val = process.env[name]?.trim();
  if (val) return val;
  if (isProd) {
    throw new Error(`Missing required environment variable in production: ${name}`);
  }
  return devFallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  jwtSecret: getRequired('JWT_SECRET', 'dev-jwt-secret-change-in-production-32-chars'),
  cronSecret: getRequired('CRON_SECRET', 'dev-cron-secret-change-in-production-32-chars'),
  enableLocalCron: process.env.ENABLE_LOCAL_CRON === 'true',
  emailProvider: (process.env.EMAIL_PROVIDER || 'console').toLowerCase() as
    | 'console'
    | 'gmail'
    | 'resend'
    | 'brevo',
  emailFrom: process.env.EMAIL_FROM || 'To-Do House <no-reply@example.com>',
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  brevoApiKey: process.env.BREVO_API_KEY || '',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@todohouse.local').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123456',
  adminDisplayName: (process.env.ADMIN_NAME || 'Quản trị viên').trim(),
};
