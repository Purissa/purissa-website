import path from 'node:path';
import { loadEnvironment, loadConfig } from '../server/config.js';
import { openDatabase, migrate } from '../server/database.js';
import { createStorage } from '../server/storage.js';
import { importBundle } from '../server/backup.js';
loadEnvironment();
const config = loadConfig();
const input = process.argv[process.argv.indexOf('--from') + 1];
if (!process.argv.includes('--from') || !input)
  throw new Error(
    'Usage: npm run restore -- --from /backup-folder [--dry-run]',
  );
if (
  !process.argv.includes('--dry-run') &&
  !process.argv.includes('--confirm-empty-target')
)
  throw new Error(
    'Run --dry-run first, then add --confirm-empty-target to import into an empty target.',
  );
const db = await openDatabase(config),
  storage = await createStorage(config);
try {
  await migrate(db, config.root);
  console.log(
    JSON.stringify(
      await importBundle(db, storage, path.resolve(input), {
        dryRun: process.argv.includes('--dry-run'),
      }),
      null,
      2,
    ),
  );
} finally {
  storage.close();
  await db.close();
}
