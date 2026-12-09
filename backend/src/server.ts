import { createApp } from './app';
import { env } from './shared/config/env';
import { bootstrapDatabase } from './shared/database/bootstrapDatabase';
import { disconnectDatabase } from './shared/database/prisma';
import { logger } from './shared/utils/logger';

async function startServer(): Promise<void> {
  await bootstrapDatabase(env.databaseUrl);

  const app = createApp();

  const server = app.listen(env.port, () => {
    logger.info('TimeToWork API started', {
      port: env.port,
      nodeEnv: env.nodeEnv,
    });
  });

  async function shutdown(signal: string): Promise<void> {
    logger.info('Shutting down TimeToWork API', { signal });

    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
}

void startServer().catch(error => {
  logger.error('Failed to start TimeToWork API', {
    error: error instanceof Error ? error.message : 'Unknown startup error',
  });
  process.exit(1);
});
