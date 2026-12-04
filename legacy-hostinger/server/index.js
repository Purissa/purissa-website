import { loadEnvironment, loadConfig } from './config.js';
import { createApp } from './app.js';
try {
  loadEnvironment();
  const config = loadConfig();
  const app = await createApp(config);
  const address = await app.listen();
  console.log('Purissa listening on port ' + address.port);
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
} catch (error) {
  console.error('Startup failed: ' + error.message);
  process.exitCode = 1;
}
