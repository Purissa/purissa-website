import { readFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
export const TABLES = {
  events: [
    'id',
    'title',
    'hook',
    'start_date',
    'end_date',
    'caption',
    'images_json',
    'status',
    'created_at',
    'updated_at',
  ],
  site_images: [
    'id',
    'kind',
    'src',
    'upload_id',
    'title',
    'alt',
    'caption',
    'position',
    'deleted',
    'updated_at',
  ],
  uploads: ['id', 'object_key', 'mime', 'size', 'created_at'],
};
export function mysqlSql(sql) {
  return sql
    .replace(/ON CONFLICT\([^)]*\) DO UPDATE SET /g, 'ON DUPLICATE KEY UPDATE ')
    .replace(/excluded\.([a-z_]+)/g, 'VALUES($1)');
}
export async function openDatabase(config) {
  if (config.databaseDriver === 'mysql') {
    const { createPool } = await import('mysql2/promise');
    const pool = createPool({
      host: config.mysqlHost,
      port: config.mysqlPort,
      user: config.mysqlUser,
      password: config.mysqlPassword,
      database: config.mysqlDatabase,
      charset: 'utf8mb4',
      connectionLimit: 5,
      waitForConnections: true,
      enableKeepAlive: true,
      supportBigNumbers: true,
      bigNumberStrings: false,
      dateStrings: true,
      ...(config.mysqlTls ? { ssl: { rejectUnauthorized: true } } : {}),
    });
    await pool.query('SELECT 1');
    const execute = async (sql, values = [], connection = pool) => {
      const [result] = await connection.execute(mysqlSql(sql), values);
      return Array.isArray(result)
        ? { results: result, meta: { changes: 0 } }
        : { results: [], meta: { changes: result.affectedRows } };
    };
    const db = adapter('mysql', execute, async (jobs) => {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const result = [];
        for (const job of jobs)
          result.push(await execute(job.sql, job.values, connection));
        await connection.commit();
        return result;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    });
    db.pool = pool;
    db.close = () => pool.end();
    return db;
  }
  const { DatabaseSync } = await import('node:sqlite');
  await mkdir(path.dirname(config.sqlitePath), { recursive: true });
  const connection = new DatabaseSync(config.sqlitePath);
  connection.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  const execute = (sql, values = []) => {
    const query = connection.prepare(sql);
    if (/^\s*SELECT/i.test(sql))
      return { results: query.all(...values), meta: { changes: 0 } };
    const result = query.run(...values);
    return { results: [], meta: { changes: Number(result.changes) } };
  };
  const db = adapter('sqlite', execute, (jobs) => {
    connection.exec('BEGIN IMMEDIATE');
    try {
      const results = jobs.map((job) => execute(job.sql, job.values));
      connection.exec('COMMIT');
      return results;
    } catch (error) {
      connection.exec('ROLLBACK');
      throw error;
    }
  });
  db.exec = (sql) => connection.exec(sql);
  db.close = async () => connection.close();
  return db;
}
function adapter(dialect, execute, batch) {
  return {
    dialect,
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) {
          return { ...this, values };
        },
        async first() {
          return (await execute(this.sql, this.values)).results[0] || null;
        },
        async all() {
          return execute(this.sql, this.values);
        },
        async run() {
          return execute(this.sql, this.values);
        },
      };
    },
    async batch(jobs) {
      return batch(jobs);
    },
  };
}
export async function migrate(db, root) {
  const lock = db.dialect === 'mysql' ? await db.pool.getConnection() : null;
  try {
    if (lock) {
      const [rows] = await lock.query(
        "SELECT GET_LOCK('purissa-schema-migrations',30) AS acquired",
      );
      if (rows[0].acquired !== 1)
        throw new Error('Database migration is already in progress');
      await lock.query(
        'CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(128) PRIMARY KEY, checksum VARCHAR(64) NOT NULL) ENGINE=InnoDB',
      );
    } else
      db.exec(
        'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL)',
      );
    const directory = path.join(root, 'migrations', db.dialect);
    for (const name of (await readdir(directory))
      .filter((name) => name.endsWith('.sql'))
      .sort()) {
      const sql = await readFile(path.join(directory, name), 'utf8'),
        checksum = createHash('sha256').update(sql).digest('hex');
      const prior = await db
        .prepare('SELECT checksum FROM schema_migrations WHERE name=?')
        .bind(name)
        .first();
      if (prior) {
        if (prior.checksum !== checksum)
          throw new Error('Applied migration checksum changed: ' + name);
        continue;
      }
      for (const statement of sql
        .split(';')
        .map((value) => value.trim())
        .filter(Boolean)) {
        if (lock) await lock.query(statement);
        else db.exec(statement);
      }
      await seedDefaults(db, root);
      await db
        .prepare('INSERT INTO schema_migrations (name,checksum) VALUES (?,?)')
        .bind(name, checksum)
        .run();
    }
  } finally {
    if (lock) {
      try {
        await lock.query("SELECT RELEASE_LOCK('purissa-schema-migrations')");
      } finally {
        lock.release();
      }
    }
  }
}
async function seedDefaults(db, root) {
  const images = JSON.parse(
      await readFile(path.join(root, 'src/data/imageDefaults.json'), 'utf8'),
    ),
    event = JSON.parse(
      await readFile(path.join(root, 'src/data/legacyEvent.json'), 'utf8'),
    );
  const insert = db.dialect === 'mysql' ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
  const jobs = images.map((image) =>
    db
      .prepare(
        insert +
          ' INTO site_images (id,kind,src,upload_id,title,alt,caption,position,deleted,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        image.id,
        image.kind,
        image.src,
        null,
        image.title,
        image.alt,
        image.caption,
        image.position,
        0,
        0,
      ),
  );
  jobs.push(
    db
      .prepare(
        insert +
          ' INTO events (id,title,hook,start_date,end_date,caption,images_json,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      )
      .bind(
        event.id,
        event.title,
        event.hook,
        event.startDate,
        event.endDate,
        event.caption,
        JSON.stringify(event.images),
        event.status,
        0,
        0,
      ),
  );
  await db.batch(jobs);
}
