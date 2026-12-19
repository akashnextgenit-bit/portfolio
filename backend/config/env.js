import 'dotenv/config';

const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
export function validateEnv() {
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Configuration error in config/env.js: missing ${missing.join(', ')}`);
  if (process.env.NODE_ENV === 'production') {
    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
      if ((process.env[key] || '').length < 32) throw new Error(`${key} must contain at least 32 characters in production.`);
    }
    if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) throw new Error('JWT access and refresh secrets must be different.');
    if (process.env.COOKIE_SECURE !== 'true') throw new Error('COOKIE_SECURE=true is required in production.');
  }
}
export function mongoSummary(uri = process.env.MONGODB_URI) { const parsed = new URL(uri); return { host: parsed.hostname, database: parsed.pathname.slice(1) || '(default)', protocol: parsed.protocol }; }
export const env = { nodeEnv: process.env.NODE_ENV || 'development', port: Number(process.env.PORT || 5000), apiUrl: process.env.API_URL || `http://localhost:${process.env.PORT || 5000}`, mongoUri: process.env.MONGODB_URI, mongoDirectSeeds: process.env.MONGODB_DIRECT_SEEDS || '', mongoReplicaSet: process.env.MONGODB_REPLICA_SET || '', clientUrl: process.env.CLIENT_URL || 'http://localhost:5500', adminUrl: process.env.ADMIN_URL || '', accessSecret: process.env.JWT_ACCESS_SECRET, refreshSecret: process.env.JWT_REFRESH_SECRET, accessExpires: process.env.JWT_ACCESS_EXPIRES_IN || '15m', refreshExpires: process.env.JWT_REFRESH_EXPIRES_IN || '7d', cookieSecure: process.env.COOKIE_SECURE === 'true', uploadMaxMb: Number(process.env.UPLOAD_MAX_MB || 5), smtp: { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), user: process.env.SMTP_USER, pass: process.env.SMTP_PASS, from: process.env.SMTP_FROM || 'Akash NextGen IT <akashnextgenit@gmail.com>' }, adminNotificationEmail: process.env.ADMIN_NOTIFICATION_EMAIL || 'akashnextgenit@gmail.com', googleSheet: { webhookUrl: process.env.GOOGLE_SHEET_WEBHOOK_URL, secret: process.env.GOOGLE_SHEET_SECRET }, whatsapp: { token: process.env.WHATSAPP_ACCESS_TOKEN || '', phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '', graphVersion: process.env.WHATSAPP_GRAPH_VERSION || 'v23.0', templateName: process.env.WHATSAPP_TEMPLATE_NAME || '', templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' } };
