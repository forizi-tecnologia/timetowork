import pg from 'pg';
import { e2eEnv } from './env';

const { Pool } = pg;

const SAFE_DATABASE_SUFFIX = /_(e2e|test)$/i;
const VALID_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export interface E2eUserRecord {
  id: string;
  email: string;
  name: string;
  rules: number;
  hasPassword: boolean;
  passwordHash: string;
  lastLoginAt: Date | null;
  scheduleId: string | null;
  sessionCount: number;
}

export function extractDatabaseName(connectionString: string): string {
  const parsed = new URL(connectionString);
  const databaseName = parsed.pathname.replace(/^\//, '');

  if (!VALID_IDENTIFIER.test(databaseName))
    throw new Error(`Invalid database name in E2E connection string: "${databaseName}".`);

  return databaseName;
}

export function assertSafeE2eDatabase(connectionString: string = e2eEnv.dbUrl): string {
  const databaseName = extractDatabaseName(connectionString);

  if (!SAFE_DATABASE_SUFFIX.test(databaseName))
    throw new Error(
      `Refusing to run destructive E2E operation against "${databaseName}". Database name must end with _e2e or _test.`,
    );

  return databaseName;
}

let sharedPool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (!sharedPool) {
    assertSafeE2eDatabase(e2eEnv.dbUrl);
    sharedPool = new Pool({ connectionString: e2eEnv.dbUrl });
  }

  return sharedPool;
}

export async function closeDbPool(): Promise<void> {
  if (!sharedPool) return;

  const poolToClose = sharedPool;
  sharedPool = null;
  await poolToClose.end();
}

export async function findUserByEmail(email: string): Promise<E2eUserRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await getPool().query<{
    id: string;
    email: string;
    name: string;
    rules: number;
    hasPassword: boolean;
    passwordHash: string;
    lastLoginAt: Date | null;
    scheduleId: string | null;
    sessionCount: string;
  }>(
    `SELECT
      u.id,
      u.email,
      u.name,
      u.rules,
      u."hasPassword",
      u."passwordHash",
      u."lastLoginAt",
      ws.id AS "scheduleId",
      COUNT(s.id)::text AS "sessionCount"
    FROM "User" u
    LEFT JOIN "WorkSchedule" ws ON ws."userId" = u.id
    LEFT JOIN "Session" s ON s."userId" = u.id
    WHERE u.email = $1
    GROUP BY u.id, ws.id`,
    [normalizedEmail],
  );

  const row = result.rows[0];

  if (!row) return null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    rules: row.rules,
    hasPassword: row.hasPassword,
    passwordHash: row.passwordHash,
    lastLoginAt: row.lastLoginAt,
    scheduleId: row.scheduleId,
    sessionCount: Number(row.sessionCount),
  };
}

export interface E2eWorkSessionRecord {
  id: string;
  userId: string;
  workDate: string;
  startTime: Date | null;
  lunchTime: Date | null;
  returnTime: Date | null;
  endTime: Date | null;
  autoEnded: boolean;
}

export async function findWorkSessionsByUserEmail(email: string): Promise<E2eWorkSessionRecord[]> {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await getPool().query<{
    id: string;
    userId: string;
    workDate: string;
    startTime: Date | null;
    lunchTime: Date | null;
    returnTime: Date | null;
    endTime: Date | null;
    autoEnded: boolean;
  }>(
    `SELECT
      ws.id,
      ws."userId",
      ws."workDate"::text AS "workDate",
      ws."startTime",
      ws."lunchTime",
      ws."returnTime",
      ws."endTime",
      ws."autoEnded"
    FROM "WorkSession" ws
    INNER JOIN "User" u ON u.id = ws."userId"
    WHERE u.email = $1
    ORDER BY ws."workDate" DESC`,
    [normalizedEmail],
  );

  return result.rows;
}

export async function deleteUserByEmail(email: string): Promise<void> {
  assertSafeE2eDatabase(e2eEnv.dbUrl);
  const normalizedEmail = email.trim().toLowerCase();
  await getPool().query('DELETE FROM "User" WHERE email = $1', [normalizedEmail]);
}

export async function truncateAllE2eTables(): Promise<void> {
  assertSafeE2eDatabase(e2eEnv.dbUrl);
  const pool = getPool();
  const result = await pool.query<{ tablename: string }>(
    `SELECT tablename
     FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );

  if (result.rows.length === 0) return;

  const quotedTables = result.rows
    .map(row => `"${row.tablename.replaceAll('"', '""')}"`)
    .join(', ');

  await pool.query(`TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE`);
}
