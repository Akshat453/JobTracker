import 'dotenv/config';

const isTest = process.env.NODE_ENV === 'test';
// Running as a Vercel serverless function (production or preview deployment).
const isVercel = Boolean(process.env.VERCEL) && !isTest;
const isProd = process.env.NODE_ENV === 'production' || isVercel;
// On Vercel the site and API share one origin; default CLIENT_URL to the production domain.
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest,
  isProd,
  isVercel,
  port: Number(process.env.PORT) || 5001,
  clientUrl: process.env.CLIENT_URL || vercelUrl || 'http://localhost:5173',
  mongoUri: isTest
    ? process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/jobtracker_test'
    : process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jobtracker',
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-secret' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // When set, new accounts need this invite code. Leave empty to allow open sign-up.
  registrationCode: isTest ? process.env.REGISTRATION_CODE_TEST || '' : process.env.REGISTRATION_CODE || '',
  // Number of reverse proxies in front of the app (Vercel: 1). Needed for correct client IPs in rate limiting.
  trustProxy: Number(process.env.TRUST_PROXY ?? (isProd ? 1 : 0)),
  // Vercel functions accept request bodies up to 4.5 MB, so uploads are capped at 4 MB there.
  maxUploadMb: Math.min(Number(process.env.MAX_UPLOAD_MB) || (isVercel ? 4 : 10), isVercel ? 4 : 50),
  // Shared secret Vercel Cron sends as a Bearer token to the scheduled reminder job.
  cronSecret: process.env.CRON_SECRET || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'Job Tracker <no-reply@jobtracker.local>',
  },
  reminderIntervalMin: Number(process.env.REMINDER_CHECK_INTERVAL_MIN ?? 60),
  // Time zone for reminder times in emails, for users whose browser time zone isn't known yet.
  defaultTimeZone: process.env.DEFAULT_TIME_ZONE || 'Asia/Kolkata',
  // WhatsApp Cloud API (Meta). All of token, phone number id, app secret and verify token are needed.
  whatsapp: {
    token: process.env.WHATSAPP_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    // Signs every webhook call (X-Hub-Signature-256); calls without a valid signature are rejected.
    appSecret: isTest ? 'test-whatsapp-secret' : process.env.WHATSAPP_APP_SECRET || '',
    verifyToken: isTest ? 'test-verify-token' : process.env.WHATSAPP_VERIFY_TOKEN || '',
    // The bot's number in international format without "+", shown to users for wa.me links.
    botNumber: (process.env.WHATSAPP_BOT_NUMBER || (isTest ? '15550001111' : '')).replace(/\D/g, ''),
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v23.0',
  },
};
// Key for encrypting saved job-board passwords (32 random bytes, base64 or hex). Without it the
// password vault is turned off. Changing it makes already-saved passwords unreadable.
env.vaultKey = (() => {
  const raw = (isTest ? 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=' : process.env.VAULT_KEY || '').trim();
  if (!raw) return null;
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (buf.length !== 32) { console.warn('[vault] VAULT_KEY must be 32 bytes (base64 or 64 hex characters); the password vault is off.'); return null; }
  return buf;
})();
env.whatsapp.enabled = isTest || Boolean(env.whatsapp.token && env.whatsapp.phoneNumberId && env.whatsapp.appSecret && env.whatsapp.verifyToken && env.whatsapp.botNumber);

if (!env.jwtSecret) {
  throw new Error('JWT_SECRET is not set. Copy server/.env.example to server/.env and fill it in.');
}

// Refuse to start in production with unsafe or missing settings.
if (isProd) {
  const problems = [];
  if (!process.env.MONGODB_URI) problems.push('MONGODB_URI is not set');
  if (!process.env.CLIENT_URL && !vercelUrl) problems.push('CLIENT_URL is not set (your frontend URL, e.g. https://your-app.vercel.app)');
  if (env.jwtSecret.length < 32 || /change-me/i.test(env.jwtSecret)) problems.push('JWT_SECRET must be a random string of at least 32 characters');
  if (env.clientUrl.split(',').some((u) => !/^https:\/\//.test(u.trim()))) problems.push('CLIENT_URL must use https:// in production');
  if (problems.length) throw new Error(`Unsafe production configuration:\n  - ${problems.join('\n  - ')}`);
}
