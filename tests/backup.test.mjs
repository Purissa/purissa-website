import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fixture } from './helpers.mjs';
import {
  exportBundle,
  importBundle,
  readBundle,
  sha256,
  importOnce,
} from '../server/backup.js';
test('Content export/import keeps IDs, Unicode, draft/private images and removed gallery records; validates before writing', async () => {
  const source = await fixture(),
    target = await fixture();
  try {
    await source.login();
    const imageBytes = await readFile(
      'public/assets/gallery/01-paired-leg-sak-yant.jpg',
    );
    const image = (
      await (
        await source.request('/api/admin/uploads', 'POST', imageBytes, {
          'Content-Type': 'image/jpeg',
        })
      ).json()
    ).image;
    const event = {
      title: 'Cerita 🪷 dengan makna',
      hook: 'Private draft',
      caption: 'Saved caption\nSecond line',
      startDate: '2027-02-01',
      endDate: '2027-02-02',
      status: 'draft',
      images: [image],
    };
    const saved = (
      await (await source.request('/api/admin/events', 'POST', event)).json()
    ).event;
    const images = (await (await source.request('/api/admin/images')).json())
      .images;
    const gallery = images.find((item) => item.kind === 'gallery');
    await source.request('/api/admin/images/' + gallery.id, 'PUT', {
      ...gallery,
      uploadId: image.id,
      deleted: true,
    });
    const directory = path.join(source.directory, 'backup');
    const exported = await exportBundle(
      source.app.db,
      source.app.storage,
      directory,
    );
    assert.equal(exported.uploads, 1);
    assert.equal(exported.events, 2);
    const raw = await readFile(path.join(directory, 'manifest.json'), 'utf8');
    assert.equal(raw.includes('token_hash'), false);
    assert.equal(raw.includes('ADMIN_PASSWORD_HASH'), false);
    assert.equal(
      (
        await importBundle(target.app.db, target.app.storage, directory, {
          dryRun: true,
        })
      ).validated,
      true,
    );
    assert.equal(
      (
        await target.app.db
          .prepare('SELECT COUNT(*) AS count FROM uploads')
          .first()
      ).count,
      0,
    );
    await importBundle(target.app.db, target.app.storage, directory);
    assert.equal(
      (await importOnce(target.app.db, target.app.storage, directory))
        .alreadyImported,
      true,
    );
    await target.login();
    const restored = (
      await (await target.request('/api/admin/events')).json()
    ).events.find((item) => item.id === saved.id);
    assert.equal(restored.title, event.title);
    assert.equal(restored.status, 'draft');
    assert.equal(restored.images[0].id, image.id);
    assert.equal((await fetch(target.base + image.url)).status, 404);
    assert.equal(
      (await (await target.request('/api/admin/images')).json()).images.find(
        (item) => item.id === gallery.id,
      ).deleted,
      true,
    );
    assert.equal(
      sha256(
        Buffer.from(await (await target.request(image.url)).arrayBuffer()),
      ),
      sha256(imageBytes),
    );
    await assert.rejects(
      () => importBundle(target.app.db, target.app.storage, directory),
      /target contains/,
    );
    const manifest = await readBundle(directory);
    const imageFile = path.join(directory, manifest.objects[0].file);
    const original = await readFile(imageFile);
    await writeFile(imageFile, Buffer.from('corrupted'));
    await assert.rejects(() => readBundle(directory), /size mismatch|checksum/);
    await writeFile(imageFile, original);
    manifest.objects[0].file = '../outside.jpg';
    const edited = Buffer.from(JSON.stringify(manifest));
    await writeFile(path.join(directory, 'manifest.json'), edited);
    await writeFile(path.join(directory, 'manifest.sha256'), sha256(edited));
    await assert.rejects(() => readBundle(directory), /Invalid backup object/);
  } finally {
    await source.close();
    await target.close();
  }
});
