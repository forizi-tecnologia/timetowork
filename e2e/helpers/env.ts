import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const E2E_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_ENV_PATH = path.join(E2E_ROOT, '.env.e2e');
const EXAMPLE_ENV_PATH = path.join(E2E_ROOT, '.env.e2e.example');

if (existsSync(LOCAL_ENV_PATH))
  dotenv.config({ path: LOCAL_ENV_PATH });
else if (existsSync(EXAMPLE_ENV_PATH))
  dotenv.config({ path: EXAMPLE_ENV_PATH });

export const e2eEnv = {
  dbUrl:
    process.env.E2E_DB_URL ??
    'postgresql://postgres:postgres@localhost:5433/timetowork_e2e?schema=public',
  backendPort: process.env.E2E_BACKEND_PORT ?? '4100',
  frontendPort: process.env.E2E_FRONTEND_PORT ?? '5174',
  baseUrl: process.env.E2E_BASE_URL ?? 'http://localhost:5174',
  backendUrl: process.env.E2E_BACKEND_URL ?? 'http://localhost:4100',
  locale: process.env.E2E_LOCALE ?? 'en-US',
  sessionSecret:
    process.env.E2E_SESSION_SECRET ??
    'e2e_only_session_secret_do_not_use_in_production_32chars',
};
