import mysql from 'mysql2/promise';
import { spawn } from 'node:child_process';
if (
  !process.env.PURISSA_TEST_MYSQL_PORT ||
  !process.env.PURISSA_TEST_MYSQL_PASSWORD
)
  throw new Error(
    'This CI-only test needs an isolated disposable MySQL service',
  );
const connection = await mysql.createConnection({
  host: '127.0.0.1',
  port: Number(process.env.PURISSA_TEST_MYSQL_PORT),
  user: 'root',
  password: process.env.PURISSA_TEST_MYSQL_PASSWORD,
});
function run(file, database) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--test', file], {
      stdio: 'inherit',
      windowsHide: true,
      env: { ...process.env, PURISSA_TEST_MYSQL_DATABASE: database },
    });
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error('MySQL test failed')),
    );
  });
}
try {
  await connection.query(
    'CREATE DATABASE purissa_ci_app CHARACTER SET utf8mb4 COLLATE utf8mb4_bin',
  );
  await run('tests/app.test.mjs', 'purissa_ci_app');
  await connection.query(
    'CREATE DATABASE purissa_ci_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_bin',
  );
  await run('tests/mysql-restore.test.mjs', 'purissa_ci_restore');
} finally {
  await connection.end();
}
