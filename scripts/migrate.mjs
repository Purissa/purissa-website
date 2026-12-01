import { loadEnvironment, loadConfig } from '../server/config.js';
import { openDatabase, migrate } from '../server/database.js';
loadEnvironment();
const config = loadConfig();
const db = await openDatabase(config);
try {
  await migrate(db, config.root);
  console.log('Database migrations complete.');
} finally {
  await db.close();
}
