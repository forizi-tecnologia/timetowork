import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { Client } from 'pg';
import { env } from '../config/env';
import { logger } from '../utils/logger';

const execFileAsync = promisify(execFile);
const VALID_DB_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export interface ParsedDatabaseTarget {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  sslMode: string | null;
}

export function parseDatabaseUrl(rawUrl: string): ParsedDatabaseTarget {
  const parsed = new URL(rawUrl);
  const database = parsed.pathname.replace(/^\//, '');

  if (!VALID_DB_NAME_PATTERN.test(database)) {
    throw new Error(`Invalid PostgreSQL database name in DATABASE_URL: "${database}".`);
  }

  return {
    host: parsed.hostname || 'localhost',
    port: parsed.port ? Number(parsed.port) : 5432,
    user: decodeURIComponent(parsed.username || 'postgres'),
    password: decodeURIComponent(parsed.password || ''),
    database,
    sslMode: parsed.searchParams.get('sslmode'),
  };
}

async function ensureDatabaseExists(target: ParsedDatabaseTarget): Promise<void> {
  const client = new Client({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: 'postgres',
    ssl: target.sslMode === 'require' ? { rejectUnauthorized: false } : undefined,
  });

  await client.connect();
  try {
    const existing = await client.query<{ exists: number }>(
      'SELECT 1 AS exists FROM pg_database WHERE datname = $1',
      [target.database],
    );

    if ((existing.rowCount ?? 0) === 0) {
      await client.query(`CREATE DATABASE "${target.database}"`);
      logger.info('Created PostgreSQL database on startup', { database: target.database });
    }
  } finally {
    await client.end();
  }
}

function resolveBackendRoot(): string {
  const cwdCandidate = process.cwd();
  if (existsSync(path.join(cwdCandidate, 'prisma', 'schema.prisma'))) {
    return cwdCandidate;
  }

  const relativeCandidate = path.resolve(__dirname, '../../..');
  if (existsSync(path.join(relativeCandidate, 'prisma', 'schema.prisma'))) {
    return relativeCandidate;
  }

  return cwdCandidate;
}

async function runPrismaMigrations(backendRoot: string): Promise<void> {
  const localPrismaBin = path.join(backendRoot, 'node_modules', '.bin', 'prisma');
  const command = existsSync(localPrismaBin) ? localPrismaBin : 'npx';
  const args = existsSync(localPrismaBin)
    ? ['migrate', 'deploy']
    : ['prisma', 'migrate', 'deploy'];

  const { stdout } = await execFileAsync(command, args, {
    cwd: backendRoot,
    env: process.env,
  });

  logger.info('Prisma migrations synchronized', {
    output: stdout.trim().split('\n').pop() ?? 'done',
  });
}

export async function bootstrapDatabase(databaseUrl: string = env.databaseUrl): Promise<void> {
  const target = parseDatabaseUrl(databaseUrl);

  try {
    await ensureDatabaseExists(target);
  } catch (error) {
    logger.warn('Could not verify or create database via postgres maintenance DB; checking target DB directly', {
      database: target.database,
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
  }

  await runPrismaMigrations(resolveBackendRoot());
}
