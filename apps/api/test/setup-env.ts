/**
 * Jest setup (package.json → jest.setupFiles). A complete, inert environment so `getEnv()`
 * validates without reading the developer's real secrets or sending mail.
 *
 * The .env loader only fills variables that are still undefined, so SMTP and API keys are set
 * to '' here: the real credentials in apps/api/.env are never picked up by tests.
 */
const secret = 'test-secret-'.padEnd(48, 'x');

const testEnv: Record<string, string> = {
  NODE_ENV: 'test',
  APP_ENV: 'test',
  DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
  REDIS_URL: 'redis://127.0.0.1:6379/15',
  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  OTP_HMAC_SECRET: secret,
  PII_BLIND_INDEX_KEY: secret,
  PII_LOCAL_MASTER_KEY: `b64:${Buffer.alloc(32, 7).toString('base64')}`,
  STORAGE_SIGNING_SECRET: secret,
  WEB_APP_URL: 'https://24freelancing.test',
  EMAIL_PROVIDER: 'log',
  EMAIL_FROM: '24 Freelancing <no-reply@24freelancing.com>',
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
  SUPPORT_SMTP_USER: '',
  SUPPORT_SMTP_PASS: '',
  RESEND_API_KEY: '',
  LOG_LEVEL: 'error',
};

for (const [k, v] of Object.entries(testEnv)) process.env[k] = v;
