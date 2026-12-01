import { spawn } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { ROOT } from '../server/config.js';
import mysql from 'mysql2/promise';
const executable =
  process.env.MYSQLD_PATH ||
  (process.platform === 'win32'
    ? 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysqld.exe'
    : 'mysqld');
const base =
  process.env.MYSQL_BASEDIR ||
  (process.platform === 'win32'
    ? path.dirname(path.dirname(executable))
    : null);
await mkdir(path.join(ROOT, '.local'), { recursive: true });
const directory = await mkdtemp(path.join(ROOT, '.local', 'mysql-')),
  data = path.join(directory, 'data');
await mkdir(data);
const args = [
  '--no-defaults',
  ...(base ? ['--basedir=' + base] : []),
  '--datadir=' + data,
];
function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: env || process.env,
      windowsHide: true,
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(command + ' exited with ' + code)),
    );
  });
}
const port = await new Promise((resolve) => {
  const listener = net.createServer();
  listener.listen(0, '127.0.0.1', () => {
    const port = listener.address().port;
    listener.close(() => resolve(port));
  });
});
console.log(
  'Initializing an isolated local MySQL test instance. Existing databases are not used.',
);
await run(executable, [
  ...args,
  '--initialize-insecure',
  '--log-error=' + path.join(directory, 'initialize.log'),
]);
const server = spawn(
  executable,
  [
    ...args,
    '--port=' + port,
    '--bind-address=127.0.0.1',
    '--mysqlx=OFF',
    '--skip-log-bin',
    '--innodb-buffer-pool-size=64M',
    '--max-connections=15',
    '--log-error=' + path.join(directory, 'server.log'),
  ],
  { windowsHide: true, stdio: 'ignore' },
);
let connection;
let stopped = false;
server.once('exit', () => {
  stopped = true;
});
try {
  for (let i = 0; i < 120; i++) {
    if (stopped) throw new Error('Isolated MySQL stopped; see ' + directory);
    try {
      connection = await mysql.createConnection({
        host: '127.0.0.1',
        port,
        user: 'root',
        connectTimeout: 500,
      });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  if (!connection) throw new Error('MySQL startup timed out');
  const password = randomBytes(24).toString('hex');
  await connection.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [
    password,
  ]);
  await connection.query(
    'CREATE DATABASE purissa_test CHARACTER SET utf8mb4 COLLATE utf8mb4_bin',
  );
  await run(process.execPath, ['--test', 'tests/app.test.mjs'], {
    ...process.env,
    PURISSA_TEST_MYSQL_PORT: String(port),
    PURISSA_TEST_MYSQL_DATABASE: 'purissa_test',
    PURISSA_TEST_MYSQL_PASSWORD: password,
  });
  await connection.query(
    'CREATE DATABASE purissa_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_bin',
  );
  await run(process.execPath, ['--test', 'tests/mysql-restore.test.mjs'], {
    ...process.env,
    PURISSA_TEST_MYSQL_PORT: String(port),
    PURISSA_TEST_MYSQL_DATABASE: 'purissa_restore',
    PURISSA_TEST_MYSQL_PASSWORD: password,
  });
  console.log('Real MySQL integration test passed.');
} finally {
  if (connection) {
    await connection.query('SHUTDOWN').catch(() => {});
    await connection.end().catch(() => {});
  }
  if (!stopped)
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        server.kill();
        resolve();
      }, 5000);
      server.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
}
