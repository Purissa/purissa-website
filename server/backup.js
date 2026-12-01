import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { TABLES } from './database.js';
import { validObjectKey } from './storage.js';
import { validateEvent, imageMime } from './api.js';
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const sha256 = (bytes) =>
  createHash('sha256').update(bytes).digest('hex');
export async function collectTables(db) {
  const tables = {};
  for (const [table, columns] of Object.entries(TABLES)) {
    tables[table] = (
      await db
        .prepare(
          'SELECT ' +
            columns.map((name) => '`' + name + '`').join(',') +
            ' FROM `' +
            table +
            '` ORDER BY id',
        )
        .all()
    ).results;
  }
  return tables;
}
export async function writeBundle(
  directory,
  tables,
  readObject,
  metadata = {},
) {
  await mkdir(directory, { recursive: false, mode: 0o700 });
  await mkdir(path.join(directory, 'objects'), { mode: 0o700 });
  const objects = [];
  for (const upload of tables.uploads) {
    if (!uuid.test(upload.id) || !validObjectKey(upload.object_key))
      throw new Error('Invalid upload identifier');
    const bytes = await readObject(upload);
    if (bytes.length !== upload.size)
      throw new Error('Image size mismatch for ' + upload.id);
    if (imageMime(new Uint8Array(bytes)) !== upload.mime)
      throw new Error('Image MIME mismatch for ' + upload.id);
    const file = 'objects/' + upload.id + '.bin';
    await writeFile(path.join(directory, file), bytes, {
      flag: 'wx',
      mode: 0o600,
    });
    objects.push({
      id: upload.id,
      key: upload.object_key,
      mime: upload.mime,
      size: bytes.length,
      sha256: sha256(bytes),
      file,
    });
  }
  const manifest = {
    format: 'purissa-content',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...metadata,
    tables,
    objects,
  };
  const bytes = Buffer.from(JSON.stringify(manifest, null, 2));
  await writeFile(path.join(directory, 'manifest.json'), bytes, {
    flag: 'wx',
    mode: 0o600,
  });
  await writeFile(
    path.join(directory, 'manifest.sha256'),
    sha256(bytes) + '\n',
    { flag: 'wx', mode: 0o600 },
  );
  return {
    directory,
    events: tables.events.length,
    images: tables.site_images.length,
    uploads: objects.length,
  };
}
export async function exportBundle(db, storage, directory) {
  const tables = await collectTables(db);
  return writeBundle(
    directory,
    tables,
    async (upload) => {
      const object = await storage.get(upload.object_key);
      if (!object) throw new Error('Missing stored image: ' + upload.id);
      return Buffer.from(await new Response(object.body).arrayBuffer());
    },
    {
      source: 'node-backup',
      coverage: 'all-content-and-uploads',
      requiresQuiescentWrites: true,
    },
  );
}
function checkRows(tables) {
  for (const [table, columns] of Object.entries(TABLES)) {
    if (!Array.isArray(tables[table]) || tables[table].length > 100000)
      throw new Error('Invalid table: ' + table);
    const ids = new Set();
    for (const row of tables[table]) {
      if (
        !row ||
        columns.some((name) => !(name in row)) ||
        typeof row.id !== 'string' ||
        row.id.length > 64 ||
        ids.has(row.id)
      )
        throw new Error('Invalid or duplicate record in ' + table);
      ids.add(row.id);
    }
  }
  const uploads = new Map(tables.uploads.map((row) => [row.id, row]));
  for (const row of tables.uploads) {
    if (
      !uuid.test(row.id) ||
      !validObjectKey(row.object_key) ||
      row.object_key !== 'events/' + row.id ||
      !Number.isInteger(row.size) ||
      row.size < 1 ||
      row.size > 5 * 1024 * 1024 ||
      !Number.isSafeInteger(row.created_at)
    )
      throw new Error('Invalid upload metadata');
  }
  for (const row of tables.events) {
    if (
      !uuid.test(row.id) ||
      !Number.isSafeInteger(row.created_at) ||
      !Number.isSafeInteger(row.updated_at)
    )
      throw new Error('Invalid event metadata');
    const event = validateEvent({
      title: row.title,
      hook: row.hook,
      caption: row.caption,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
      images: JSON.parse(row.images_json),
    });
    for (const image of event.images)
      if (!image.url && !uploads.has(image.id))
        throw new Error('Event references a missing upload');
  }
  for (const row of tables.site_images) {
    if (
      !['general', 'gallery'].includes(row.kind) ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      row.title.length > 120 ||
      typeof row.alt !== 'string' ||
      !row.alt.trim() ||
      row.alt.length > 300 ||
      typeof row.caption !== 'string' ||
      row.caption.length > 500 ||
      !Number.isInteger(row.position) ||
      row.position < 0 ||
      row.position > 10000 ||
      ![0, 1].includes(row.deleted) ||
      !Number.isSafeInteger(row.updated_at)
    )
      throw new Error('Invalid image record');
    if (
      row.kind === 'general' &&
      !['home-intro', 'sak-yant-philosophy'].includes(row.id)
    )
      throw new Error('Unknown general-image slot');
    if (row.upload_id) {
      if (!uploads.has(row.upload_id) || row.src !== '/media/' + row.upload_id)
        throw new Error('Image references a missing upload');
    } else if (
      typeof row.src !== 'string' ||
      !/^\/assets\/(gallery|events)\/[a-z0-9-]+\.(jpg|png|webp)$/.test(row.src)
    )
      throw new Error('Invalid bundled image path');
  }
}
export async function readBundle(directory) {
  if (
    (await stat(path.join(directory, 'manifest.json'))).size >
    50 * 1024 * 1024
  )
    throw new Error('Manifest is too large');
  const bytes = await readFile(path.join(directory, 'manifest.json'));
  if (bytes.length > 50 * 1024 * 1024) throw new Error('Manifest is too large');
  const checksum = (
    await readFile(path.join(directory, 'manifest.sha256'), 'utf8')
  ).trim();
  if (sha256(bytes) !== checksum)
    throw new Error('Manifest checksum does not match');
  const manifest = JSON.parse(bytes);
  if (
    manifest.format !== 'purissa-content' ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.objects)
  )
    throw new Error('Unsupported backup format');
  checkRows(manifest.tables);
  if (manifest.objects.length !== manifest.tables.uploads.length)
    throw new Error('Object count does not match');
  const ids = new Set();
  for (const object of manifest.objects) {
    const upload = manifest.tables.uploads.find((row) => row.id === object.id);
    if (
      !upload ||
      ids.has(object.id) ||
      object.file !== 'objects/' + object.id + '.bin' ||
      object.key !== upload.object_key ||
      object.mime !== upload.mime ||
      object.size !== upload.size ||
      !/^[a-f0-9]{64}$/.test(object.sha256)
    )
      throw new Error('Invalid backup object');
    ids.add(object.id);
    if ((await stat(path.join(directory, object.file))).size !== object.size)
      throw new Error('Image size mismatch');
    const image = await readFile(path.join(directory, object.file));
    if (
      image.length !== object.size ||
      sha256(image) !== object.sha256 ||
      imageMime(new Uint8Array(image)) !== object.mime
    )
      throw new Error('Image checksum or type mismatch: ' + object.id);
  }
  return manifest;
}
export async function importBundle(
  db,
  storage,
  directory,
  { dryRun = false } = {},
) {
  const manifest = await readBundle(directory);
  const eventCount = await db
      .prepare(
        'SELECT COUNT(*) AS count FROM events WHERE updated_at <> 0 OR created_at <> 0',
      )
      .first(),
    imageCount = await db
      .prepare(
        'SELECT COUNT(*) AS count FROM site_images WHERE updated_at <> 0',
      )
      .first(),
    uploadCount = await db
      .prepare('SELECT COUNT(*) AS count FROM uploads')
      .first();
  if (eventCount.count || imageCount.count || uploadCount.count)
    throw new Error(
      'Restore refused: target contains edited content or uploads. Use a fresh database; existing content will not be overwritten.',
    );
  if (dryRun)
    return {
      validated: true,
      events: manifest.tables.events.length,
      images: manifest.tables.site_images.length,
      uploads: manifest.objects.length,
    };
  for (const object of manifest.objects) {
    const existing = await storage.get(object.key);
    if (existing) {
      if (
        sha256(Buffer.from(await new Response(existing.body).arrayBuffer())) !==
        object.sha256
      )
        throw new Error(
          'Existing object differs; restore refused: ' + object.id,
        );
    } else
      await storage.put(
        object.key,
        await readFile(path.join(directory, object.file)),
        { httpMetadata: { contentType: object.mime } },
      );
  }
  const jobs = [
    'admin_sessions',
    'login_attempts',
    'events',
    'site_images',
    'uploads',
  ].map((table) => db.prepare('DELETE FROM `' + table + '`'));
  for (const [table, columns] of Object.entries(TABLES))
    for (const row of manifest.tables[table])
      jobs.push(
        db
          .prepare(
            'INSERT INTO `' +
              table +
              '` (' +
              columns.map((name) => '`' + name + '`').join(',') +
              ') VALUES (' +
              columns.map(() => '?').join(',') +
              ')',
          )
          .bind(...columns.map((name) => row[name])),
      );
  jobs.push(
    db
      .prepare(
        'INSERT INTO content_imports (checksum,imported_at) VALUES (?,?)',
      )
      .bind(
        sha256(await readFile(path.join(directory, 'manifest.json'))),
        Date.now(),
      ),
  );
  await db.batch(jobs);
  return {
    imported: true,
    events: manifest.tables.events.length,
    images: manifest.tables.site_images.length,
    uploads: manifest.objects.length,
  };
}

export async function importOnce(db, storage, directory) {
  const manifestBytes = await readFile(path.join(directory, 'manifest.json'));
  const checksum = sha256(manifestBytes);
  const existing = await db
    .prepare('SELECT checksum FROM content_imports WHERE checksum=?')
    .bind(checksum)
    .first();
  if (existing) return { alreadyImported: true };
  return importBundle(db, storage, directory);
}
