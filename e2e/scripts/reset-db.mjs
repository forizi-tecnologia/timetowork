import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const E2E_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL_ENV_PATH = path.join(E2E_ROOT, '.env.e2e');
const EXAMPLE_ENV_PATH = path.join(E2E_ROOT, '.env.e2e.example');

if (existsSync(LOCAL_ENV_PATH))
  dotenv.config({ path: LOCAL_ENV_PATH });
else if (existsSync(EXAMPLE_ENV_PATH))
  dotenv.config({ path: EXAMPLE_ENV_PATH });

const dbUrl =
  process.env.E2E_DB_URL ??
  'postgresql://postgres:postgres@localhost:5433/timetowork_e2e?schema=public';

const parsed = new URL(dbUrl);
const databaseName = parsed.pathname.replace(/^\//, '');

if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(databaseName) || !/_(e2e|test)$/i.test(databaseName))
  throw new Error(
    `Refusing to reset database "${databaseName}". Database name must end with _e2e or _test.`,
  );

const client = new pg.Client({ connectionString: dbUrl });

try {
  await client.connect();
  const result = await client.query(
    `SELECT tablename
     FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );

  if (result.rows.length > 0) {
    const quotedTables = result.rows
      .map(row => `"${String(row.tablename).replaceAll('"', '""')}"`)
      .join(', ');
    await client.query(`TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE`);
  }

  process.stdout.write(`Reset E2E database "${databaseName}" (${result.rows.length} tables).\n`);
} finally {
  await client.end();
}
