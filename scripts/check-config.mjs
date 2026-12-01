import { loadEnvironment, loadConfig } from '../server/config.js';
try {
  loadEnvironment();
  const config = loadConfig();
  console.log(
    JSON.stringify(
      {
        valid: true,
        mode: config.production ? 'production' : 'development',
        database: config.databaseDriver,
        storage: config.storageDriver,
        origin: config.origin,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
