import { toDhakaDate } from '../common/dates';
import { loadConfig } from '../config/config';
import { openDatabase } from './database';
import { seed } from './seed';

/** Loads invented demo data into an empty database. The password comes from SEED_USER_PASSWORD. */
async function main(): Promise<void> {
  const password = process.env.SEED_USER_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set SEED_USER_PASSWORD (at least 8 characters)');
  const handle = openDatabase(loadConfig().databaseUrl);
  try {
    const now = new Date();
    const result = await seed(handle.db, password, toDhakaDate(now), now);
    process.stdout.write(result.seeded ? `Seeded ${result.companies} demo companies\n` : 'Seed skipped: data exists\n');
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`Seed failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exit(1);
});
