import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fixture } from './helpers.mjs';
import { createApp } from '../build/server/app.js';
test('Packaged Node runtime serves React deep links and APIs from its self-contained build folder', async () => {
  const f = await fixture();
  let app;
  try {
    app = await createApp({
      ...f.config,
      root: path.resolve('build'),
      port: 0,
    });
    const address = await app.listen();
    const origin = 'http://127.0.0.1:' + address.port;
    const response = await fetch(origin + '/gallery');
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id="root"/);
    assert.equal((await fetch(origin + '/api/content')).status, 200);
    assert.equal(
      (await fetch(origin + '/src/data/imageDefaults.json')).status,
      404,
    );
  } finally {
    if (app) await app.close();
    await f.close();
  }
});
