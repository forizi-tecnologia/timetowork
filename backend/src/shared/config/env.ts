import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_PORT = 4000;
const DEFAULT_EMAIL_PORT = 587;
const DEFAULT_SESSION_TTL_DAYS = 30;

function parsePositiveInt(rawValue: string | undefined, fallback: number): number {
  const parsed = Number(rawValue);

  if (!rawValue || !Number.isInteger(parsed) || parsed <= 0) return fallback;

  return parsed;
}

function parseTrustProxy(rawValue: string | undefined): boolean | number | string {
  if (!rawValue) return false;

  const trimmed = rawValue.trim();

  if (trimmed === '' || trimmed === 'false' || trimmed === '0') return false;

  if (trimmed === 'true') return true;

  const numeric = Number(trimmed);

  if (Number.isInteger(numeric) && numeric > 0) return numeric;

  return trimmed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parsePositiveInt(process.env.PORT, DEFAULT_PORT),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/timetowork?schema=public',
  sessionSecret:
    process.env.SESSION_SECRET ?? 'dev_only_session_secret_change_in_production_32chars',
  emailHost: process.env.EMAIL_HOST ?? 'smtp.gmail.com',
  emailPort: parsePositiveInt(process.env.EMAIL_PORT, DEFAULT_EMAIL_PORT),
  emailUsername: process.env.EMAIL_USERNAME ?? '',
  emailPassword: process.env.EMAIL_PASSWORD ?? '',
  emailFromName: process.env.EMAIL_FROM_NAME ?? 'Time to Work',
  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:5173',
  sessionTtlDays: parsePositiveInt(process.env.SESSION_TTL_DAYS, DEFAULT_SESSION_TTL_DAYS),
  googleClientId: (process.env.GOOGLE_CLIENT_ID ?? '').trim(),
  disableRateLimit:
    (process.env.NODE_ENV ?? 'development') !== 'production' &&
    process.env.DISABLE_RATE_LIMIT === 'true',
};
