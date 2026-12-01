import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { loadConfig } from '../server/config.js';
import { validObjectKey } from '../server/storage.js';
import { mysqlSql } from '../server/database.js';
const salt = randomBytes(16);
const admin = {
  ADMIN_USERNAME: 'test_admin',
  ADMIN_PASSWORD_HASH:
    'pbkdf2-sha256$600000$' +
    salt.toString('hex') +
    '$' +
    pbkdf2Sync('not-a-real-password', salt, 600000, 32, 'sha256').toString(
      'hex',
    ),
  ADMIN_RATE_KEY: randomBytes(32).toString('hex'),
};
test('Production rejects missing secrets, SQLite, insecure origins and deployment-local uploads', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }));
  const base = {
    ...admin,
    NODE_ENV: 'production',
    PUBLIC_ORIGIN: 'https://example.test',
    DB_DRIVER: 'mysql',
    DB_NAME: 'test',
    DB_USER: 'user',
    DB_PASSWORD: 'not-real',
  };
  assert.throws(
    () => loadConfig({ ...base, STORAGE_DRIVER: 'local' }),
    /durable/,
  );
  assert.throws(() => loadConfig({ ...base, DB_DRIVER: 'sqlite' }), /MySQL/);
  assert.throws(
    () => loadConfig({ ...base, PUBLIC_ORIGIN: 'http://example.test' }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      loadConfig({
        ...base,
        UPLOAD_DIR: process.cwd() + '/dist/uploads',
        PERSISTENT_UPLOADS_CONFIRMED: 'true',
      }),
    /outside/,
  );
  assert.equal(
    loadConfig({
      ...base,
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
      S3_BUCKET: 'test',
      S3_ACCESS_KEY_ID: 'test',
      S3_SECRET_ACCESS_KEY: 'not-real',
    }).databaseDriver,
    'mysql',
  );
});
test('Storage only accepts controlled UUID keys; MySQL upserts use parameters and the right dialect', () => {
  assert.equal(validObjectKey('../.env'), false);
  assert.equal(validObjectKey('events/../../secret'), false);
  assert.equal(
    validObjectKey('events/140e4f90-b7e8-4758-8248-8ee647aca355'),
    true,
  );
  assert.equal(
    mysqlSql(
      'INSERT INTO table_a (id,src) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET src=excluded.src',
    ),
    'INSERT INTO table_a (id,src) VALUES (?,?) ON DUPLICATE KEY UPDATE src=VALUES(src)',
  );
});
