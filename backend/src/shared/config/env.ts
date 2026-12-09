import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_PORT = 4000;

function parsePort(rawPort: string | undefined): number {
  const parsed = Number(rawPort);
  if (!rawPort || Number.isNaN(parsed) || parsed <= 0) {
    return DEFAULT_PORT;
  }
  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parsePort(process.env.PORT),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/timetowork?schema=public',
  sessionSecret:
    process.env.SESSION_SECRET ?? 'dev_only_session_secret_change_in_production_32chars',
};
