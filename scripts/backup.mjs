import path from 'node:path';
import { loadEnvironment, loadConfig } from '../server/config.js';
import { openDatabase, migrate } from '../server/database.js';
import { createStorage } from '../server/storage.js';
import { exportBundle } from '../server/backup.js';
loadEnvironment();
const config = loadConfig();
const output = process.argv[process.argv.indexOf('--out') + 1];
if (!process.argv.includes('--out') || !output)
  throw new Error(
    'Usage: npm run backup -- --out /absolute/new-backup-folder. Pause admin edits while exporting.',
  );
const db = await openDatabase(config),
  storage = await createStorage(config);
try {
  await migrate(db, config.root);
  console.log(
    JSON.stringify(
      await exportBundle(db, storage, path.resolve(output)),
      null,
      2,
    ),
  );
} finally {
  storage.close();
  await db.close();
}
