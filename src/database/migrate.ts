import { loadConfig } from '../config/config';
import { openDatabase } from './database';

/** Applies every pending migration in ./drizzle, then exits. */
async function main(): Promise<void> {
  const handle = openDatabase(loadConfig().databaseUrl);
  try {
    await handle.migrate();
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`Migration failed: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exit(1);
});
