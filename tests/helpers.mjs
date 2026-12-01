import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { mkdtemp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
export async function fixture(options = {}) {
  await mkdir(path.join(ROOT, '.local'), { recursive: true });
  const directory = await mkdtemp(path.join(ROOT, '.local', 'test-'));
  const password = randomBytes(16).toString('hex'),
    salt = randomBytes(16);
  const env = {
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    PORT: '0',
    PUBLIC_ORIGIN: 'http://127.0.0.1:8765',
    DB_DRIVER:
      options.databaseDriver ||
      (process.env.PURISSA_TEST_MYSQL_PORT ? 'mysql' : 'sqlite'),
    SQLITE_PATH: path.join(directory, 'data.sqlite'),
    DB_HOST: '127.0.0.1',
    DB_PORT: process.env.PURISSA_TEST_MYSQL_PORT,
    DB_NAME: process.env.PURISSA_TEST_MYSQL_DATABASE,
    DB_USER: 'root',
    DB_PASSWORD: process.env.PURISSA_TEST_MYSQL_PASSWORD,
    STORAGE_DRIVER: 'local',
    UPLOAD_DIR: path.join(directory, 'uploads'),
    ADMIN_USERNAME: 'test_admin',
    ADMIN_PASSWORD_HASH:
      'pbkdf2-sha256$100000$' +
      salt.toString('hex') +
      '$' +
      pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'),
    ADMIN_RATE_KEY: randomBytes(32).toString('hex'),
  };
  const config = loadConfig(env);
  let app;
  let base;
  let cookie = '',
    csrf = '';
  async function start() {
    app = await createApp(config);
    const address = await app.listen();
    base = 'http://127.0.0.1:' + address.port;
    return app;
  }
  await start();
  return {
    get app() {
      return app;
    },
    config,
    directory,
    password,
    get base() {
      return base;
    },
    async restart() {
      await app.close();
      await start();
    },
    async request(route, method = 'GET', body, extra = {}) {
      return fetch(base + route, {
        method,
        headers: {
          Origin: config.origin,
          Cookie: cookie,
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
          ...extra,
        },
        ...(body !== undefined
          ? {
              body:
                typeof body === 'string' || body instanceof Uint8Array
                  ? body
                  : JSON.stringify(body),
            }
          : {}),
      });
    },
    async login() {
      const response = await this.request('/api/admin/login', 'POST', {
        username: 'test_admin',
        password,
      });
      if (response.status !== 200)
        throw new Error('Test login failed: ' + response.status);
      cookie = response.headers.get('set-cookie').split(';')[0];
      csrf = (await response.json()).csrf;
    },
    clearAuth() {
      cookie = '';
      csrf = '';
    },
    close: () => app.close(),
  };
}
