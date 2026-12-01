import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixture } from './helpers.mjs';
test('Node backend: protected editing, uploads, persistence, drafts, gallery restore, and safe public serving', async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request('/api/admin/events')).status, 401);
    assert.equal((await f.request('/api/admin/images')).status, 401);
    assert.equal((await f.request('/api/health')).status, 200);
    assert.equal((await f.request('/gallery')).status, 200);
    assert.equal(
      (await f.request('/admin-room')).headers.get('x-robots-tag'),
      'noindex, nofollow',
    );
    assert.equal((await f.request('/.env')).status, 404);
    assert.equal((await f.request('/server/api.js')).status, 404);
    assert.equal(
      (
        await f.request(
          '/api/admin/login',
          'POST',
          { username: 'test_admin', password: f.password },
          { Origin: 'https://evil.example' },
        )
      ).status,
      403,
    );
    await f.login();
    const before = (await (await f.request('/api/content')).json()).images;
    assert.equal(before.length, 25);
    const event = {
      title: 'New event <script>alert(1)</script> 🪷',
      hook: 'A new meaningful journey',
      caption: 'Line one\nLine two',
      startDate: '2027-01-01',
      endDate: '2027-01-03',
      images: [],
      status: 'draft',
    };
    assert.equal(
      (
        await f.request('/api/admin/events', 'POST', event, {
          'X-CSRF-Token': 'wrong',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await f.request('/api/admin/events', 'POST', {
          ...event,
          startDate: '2027-02-30',
        })
      ).status,
      400,
    );
    let response = await f.request('/api/admin/events', 'POST', event);
    assert.equal(response.status, 201);
    const saved = (await response.json()).event;
    assert.equal(
      (await (await f.request('/api/events')).json()).events.some(
        (item) => item.id === saved.id,
      ),
      false,
    );
    assert.equal(
      (await f.request('/api/admin/uploads', 'POST', '<svg onload="bad()"/>'))
        .status,
      400,
    );
    const bytes = await readFile(
      'public/assets/gallery/02-tiger-upper-arm.jpg',
    );
    response = await f.request('/api/admin/uploads', 'POST', bytes, {
      'Content-Type': 'image/jpeg',
    });
    assert.equal(response.status, 201);
    const image = (await response.json()).image;
    assert.equal((await fetch(f.base + image.url)).status, 404);
    assert.equal((await f.request(image.url)).status, 200);
    assert.deepEqual(
      (await (await f.request('/api/content')).json()).images,
      before,
    );
    response = await f.request('/api/admin/events/' + saved.id, 'PUT', {
      ...event,
      images: [image],
      status: 'published',
    });
    assert.equal(response.status, 200);
    assert.equal(
      (await (await f.request('/api/events')).json()).events.find(
        (item) => item.id === saved.id,
      ).title,
      event.title,
    );
    assert.equal((await fetch(f.base + image.url)).status, 200);
    const original = before.find((item) => item.kind === 'gallery');
    response = await f.request('/api/admin/images/' + original.id, 'PUT', {
      ...original,
      uploadId: image.id,
      title: 'Updated gallery',
      caption: 'Saved caption',
    });
    assert.equal(response.status, 200);
    const gallery = (await response.json()).image;
    assert.equal(gallery.src, image.url);
    await f.restart();
    assert.equal((await f.request('/api/admin/session')).status, 200);
    assert.equal((await f.request(image.url)).status, 200);
    assert.equal(
      (await (await f.request('/api/content')).json()).images.find(
        (item) => item.id === original.id,
      ).caption,
      'Saved caption',
    );
    assert.equal(
      (
        await f.request('/api/admin/images/' + original.id, 'PUT', {
          ...gallery,
          deleted: true,
        })
      ).status,
      200,
    );
    assert.equal(
      (await (await f.request('/api/content')).json()).images.some(
        (item) => item.id === original.id,
      ),
      false,
    );
    assert.equal(
      (
        await f.request('/api/admin/images/' + original.id, 'PUT', {
          ...gallery,
          deleted: false,
        })
      ).status,
      200,
    );
    response = await f.request('/api/admin/images', 'POST', {
      title: 'New photo',
      alt: 'New accessible description',
      caption: 'New caption',
      position: 24,
      uploadId: image.id,
      deleted: false,
    });
    assert.equal(response.status, 200);
    assert.equal((await f.request('/api/admin/logout', 'POST')).status, 200);
    assert.equal((await f.request('/api/admin/events')).status, 401);
    f.clearAuth();
    for (let i = 0; i < 5; i++)
      assert.equal(
        (
          await f.request(
            '/api/admin/login',
            'POST',
            { username: 'test_admin', password: 'incorrect' },
            {
              'CF-Connecting-IP': 'fake-' + i,
              'X-Purissa-Client-IP': 'fake-' + i,
            },
          )
        ).status,
        401,
      );
    assert.equal(
      (
        await f.request('/api/admin/login', 'POST', {
          username: 'test_admin',
          password: f.password,
        })
      ).status,
      429,
    );
  } finally {
    await f.close();
  }
});
