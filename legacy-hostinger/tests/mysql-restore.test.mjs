import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fixture } from './helpers.mjs';
import { exportBundle, importBundle } from '../server/backup.js';
test(
  'SQLite content bundle imports into real MySQL without changing IDs or uploaded bytes',
  { skip: !process.env.PURISSA_TEST_MYSQL_PORT },
  async () => {
    const source = await fixture({ databaseDriver: 'sqlite' }),
      target = await fixture();
    try {
      await source.login();
      const bytes = await readFile('public/assets/brand/purissa-logo.jpg');
      const image = (
        await (
          await source.request('/api/admin/uploads', 'POST', bytes, {
            'Content-Type': 'image/jpeg',
          })
        ).json()
      ).image;
      const payload = {
        title: 'MySQL migration 🪷',
        hook: 'Unicode and identifiers survive',
        caption: 'Caption with apostrophe: Purissa’s',
        startDate: '2027-03-01',
        endDate: '2027-03-03',
        status: 'published',
        images: [image],
      };
      const saved = (
        await (
          await source.request('/api/admin/events', 'POST', payload)
        ).json()
      ).event;
      const directory = path.join(source.directory, 'mysql-export');
      await exportBundle(source.app.db, source.app.storage, directory);
      await importBundle(target.app.db, target.app.storage, directory);
      const restored = (
        await (await target.request('/api/events')).json()
      ).events.find((event) => event.id === saved.id);
      assert.equal(restored.title, payload.title);
      assert.equal(restored.images[0].id, image.id);
      assert.deepEqual(
        Buffer.from(await (await target.request(image.url)).arrayBuffer()),
        bytes,
      );
    } finally {
      await source.close();
      await target.close();
    }
  },
);
