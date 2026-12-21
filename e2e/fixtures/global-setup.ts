import { assertSafeE2eDatabase, closeDbPool, truncateAllE2eTables } from '../helpers/db';

async function globalSetup(): Promise<void> {
  assertSafeE2eDatabase();
  await truncateAllE2eTables();
  await closeDbPool();
}

export default globalSetup;
