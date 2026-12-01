import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
export const DEPLOYMENT_ROOT =
  path.basename(ROOT) === 'build' ? path.dirname(ROOT) : ROOT;
export function loadEnvironment() {
  const file = path.join(DEPLOYMENT_ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}
export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const databaseDriver = env.DB_DRIVER || 'sqlite',
    storageDriver = env.STORAGE_DRIVER || 'local';
  if (!['mysql', 'sqlite'].includes(databaseDriver))
    throw new Error('DB_DRIVER must be mysql or sqlite');
  if (!['local', 's3'].includes(storageDriver))
    throw new Error('STORAGE_DRIVER must be local or s3');
  const config = {
    production,
    host: env.HOST || (production ? '0.0.0.0' : '127.0.0.1'),
    port: Number(env.PORT || 8765),
    origin: env.PUBLIC_ORIGIN || 'http://127.0.0.1:8765',
    databaseDriver,
    storageDriver,
    sqlitePath: path.resolve(ROOT, env.SQLITE_PATH || '.local/data.sqlite'),
    storagePath: path.resolve(ROOT, env.UPLOAD_DIR || '.local/uploads'),
    mysqlHost: env.DB_HOST || '127.0.0.1',
    mysqlPort: Number(env.DB_PORT || 3306),
    mysqlDatabase: env.DB_NAME,
    mysqlUser: env.DB_USER,
    mysqlPassword: env.DB_PASSWORD,
    mysqlTls: env.DB_TLS === 'true',
    adminUsername: env.ADMIN_USERNAME,
    adminHash: env.ADMIN_PASSWORD_HASH,
    rateKey: env.ADMIN_RATE_KEY,
    s3Endpoint: env.S3_ENDPOINT,
    s3Region: env.S3_REGION || 'auto',
    s3Bucket: env.S3_BUCKET,
    s3AccessKey: env.S3_ACCESS_KEY_ID,
    s3SecretKey: env.S3_SECRET_ACCESS_KEY,
    proxyHops: Number(env.TRUST_PROXY_HOPS || 0),
    initialImportDir: env.INITIAL_IMPORT_DIR
      ? path.resolve(env.INITIAL_IMPORT_DIR)
      : null,
    root: ROOT,
  };
  let origin;
  try {
    origin = new URL(config.origin);
  } catch {
    throw new Error('PUBLIC_ORIGIN must be a valid origin');
  }
  if (origin.origin !== config.origin)
    throw new Error('PUBLIC_ORIGIN must have no path or trailing slash');
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535)
    throw new Error('Invalid PORT');
  if (
    !Number.isInteger(config.proxyHops) ||
    config.proxyHops < 0 ||
    config.proxyHops > 5
  )
    throw new Error('Invalid TRUST_PROXY_HOPS');
  if (production) {
    if (!config.mysqlPassword)
      throw new Error('Production DB_PASSWORD cannot be empty');
    if (!config.adminHash?.startsWith('pbkdf2-sha256$600000$'))
      throw new Error(
        'Generate a production admin password with npm run admin:configure',
      );
    if (origin.protocol !== 'https:')
      throw new Error('Production PUBLIC_ORIGIN must use HTTPS');
    if (databaseDriver !== 'mysql')
      throw new Error(
        'Production requires MySQL; SQLite is for local demonstration',
      );
    if (storageDriver === 'local') {
      if (
        env.PERSISTENT_UPLOADS_CONFIRMED !== 'true' ||
        !env.UPLOAD_DIR ||
        !path.isAbsolute(env.UPLOAD_DIR)
      )
        throw new Error(
          'Production local storage needs an absolute, confirmed durable UPLOAD_DIR',
        );
      const upload = path.resolve(env.UPLOAD_DIR);
      if (inside(DEPLOYMENT_ROOT, upload))
        throw new Error(
          'Production uploads must be outside the deployment directory',
        );
    }
  }
  if (
    databaseDriver === 'mysql' &&
    (!config.mysqlDatabase ||
      !config.mysqlUser ||
      config.mysqlPassword === undefined)
  )
    throw new Error('Set DB_NAME, DB_USER, and DB_PASSWORD for MySQL');
  if (
    storageDriver === 's3' &&
    (!config.s3Endpoint ||
      !config.s3Bucket ||
      !config.s3AccessKey ||
      !config.s3SecretKey)
  )
    throw new Error('Set all S3 storage environment variables');
  if (storageDriver === 's3' && !config.s3Endpoint.startsWith('https://'))
    throw new Error('S3_ENDPOINT must use HTTPS');
  if (
    !config.adminUsername ||
    !/^pbkdf2-sha256\$(?:100000|600000)\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(
      config.adminHash || '',
    ) ||
    !/^[a-f0-9]{64}$/.test(config.rateKey || '')
  )
    throw new Error(
      'Configure ADMIN_USERNAME, ADMIN_PASSWORD_HASH, and ADMIN_RATE_KEY before starting',
    );
  if (
    config.initialImportDir &&
    (!path.isAbsolute(env.INITIAL_IMPORT_DIR) ||
      inside(DEPLOYMENT_ROOT, config.initialImportDir))
  )
    throw new Error(
      'INITIAL_IMPORT_DIR must be absolute and outside the deployment directory',
    );
  return config;
}
export function inside(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  );
}
