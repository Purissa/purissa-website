import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../server/config.js';
import { exportLegacy } from '../server/legacy-export.js';
import { readBundle } from '../server/backup.js';
test('Legacy Sites exporter preserves private references, logs out and refuses the legacy 100-event truncation', async () => {
  await mkdir(path.join(ROOT, '.local'), { recursive: true });
  const directory = await mkdtemp(path.join(ROOT, '.local', 'legacy-'));
  const images = JSON.parse(
    await readFile('src/data/imageDefaults.json', 'utf8'),
  ).map((image) => ({
    ...image,
    uploadId: null,
    deleted: false,
    updatedAt: 0,
  }));
  const legacy = JSON.parse(
    await readFile('src/data/legacyEvent.json', 'utf8'),
  );
  const imageId = '140e4f90-b7e8-4758-8248-8ee647aca355';
  const image = await readFile('public/assets/brand/purissa-logo.jpg');
  const event = {
    ...legacy,
    createdAt: 0,
    updatedAt: 123,
    images: [
      { id: imageId, url: '/media/' + imageId, caption: 'Private draft image' },
    ],
    status: 'draft',
  };
  const requests = [];
  let many = false;
  const fetchImpl = async (url, options) => {
    const route = new URL(url).pathname;
    requests.push({ route, options });
    assert.equal(new URL(url).origin, 'https://source.example');
    assert.equal(options.redirect, 'error');
    if (route === '/api/admin/login')
      return Response.json(
        { csrf: 'test-csrf' },
        {
          headers: {
            'Set-Cookie':
              '__Host-purissa_admin=local-test-token; HttpOnly; Secure; Path=/',
          },
        },
      );
    assert.equal(
      options.headers.Cookie,
      '__Host-purissa_admin=local-test-token',
    );
    if (route === '/api/admin/events')
      return Response.json({ events: many ? Array(100).fill(event) : [event] });
    if (route === '/api/admin/images') return Response.json({ images });
    if (route === '/api/admin/logout') return Response.json({ ok: true });
    if (route === '/media/' + imageId)
      return new Response(options.method === 'HEAD' ? null : image, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(image.length),
        },
      });
    throw new Error('Unexpected route');
  };
  await exportLegacy({
    source: 'https://source.example',
    username: 'test',
    password: 'test',
    output: path.join(directory, 'bundle'),
    fetchImpl,
  });
  const manifest = await readBundle(path.join(directory, 'bundle'));
  assert.equal(manifest.tables.events[0].status, 'draft');
  assert.equal(manifest.objects.length, 1);
  assert.equal(manifest.unreferencedUploadsExcluded, true);
  assert.equal(requests.at(-1).route, '/api/admin/logout');
  many = true;
  await assert.rejects(
    () =>
      exportLegacy({
        source: 'https://source.example',
        username: 'test',
        password: 'test',
        output: path.join(directory, 'too-many'),
        fetchImpl,
      }),
    /100 records/,
  );
  assert.equal(requests.at(-1).route, '/api/admin/logout');
});
