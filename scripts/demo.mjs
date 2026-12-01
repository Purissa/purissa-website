import { randomBytes, pbkdf2Sync } from 'node:crypto';
import path from 'node:path';
import { loadConfig, ROOT } from '../server/config.js';
import { createApp } from '../server/app.js';
const salt = randomBytes(16),
  password =
    process.env.PURISSA_LOCAL_PASSWORD || randomBytes(12).toString('hex');
const config = loadConfig({
  NODE_ENV: 'development',
  HOST: '127.0.0.1',
  PORT: process.env.PORT || '8765',
  PUBLIC_ORIGIN: 'http://127.0.0.1:' + (process.env.PORT || '8765'),
  DB_DRIVER: 'sqlite',
  SQLITE_PATH: '.local/demo/data.sqlite',
  STORAGE_DRIVER: 'local',
  UPLOAD_DIR: '.local/demo/uploads',
  ADMIN_USERNAME: 'purissa_admin',
  ADMIN_PASSWORD_HASH:
    'pbkdf2-sha256$100000$' +
    salt.toString('hex') +
    '$' +
    pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'),
  ADMIN_RATE_KEY: randomBytes(32).toString('hex'),
});
const app = await createApp(config);
await app.listen();
console.log('Local demo: ' + config.origin);
console.log('Admin: ' + config.origin + '/admin-room');
console.log('Username: purissa_admin');
console.log('Local-only password: ' + password);
console.log(
  'Demo content persists under .local/demo. The login password changes on restart unless PURISSA_LOCAL_PASSWORD is set.',
);
const close = async () => {
  await app.close();
  process.exit();
};
process.on('SIGINT', close);
process.on('SIGTERM', close);
