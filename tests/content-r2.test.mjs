import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeR2Store, CONTENT_KEY } from '../src/local/r2Store.js';
import {
  defaultContent,
  validateContent,
  visibleContent,
} from '../src/contentModel.js';
const images = JSON.parse(
  await readFile(
    new URL('../src/data/imageDefaults.json', import.meta.url),
    'utf8',
  ),
);
const event = JSON.parse(
  await readFile(
    new URL('../src/data/legacyEvent.json', import.meta.url),
    'utf8',
  ),
);
const config = {
  endpoint: 'https://' + 'a'.repeat(32) + '.r2.cloudflarestorage.com',
  publicBase: 'https://media.example.com',
  bucket: 'purissa-media',
  accessKey: 'test',
  secretKey: 'test',
};
const initial = () => defaultContent(images, event);
function mock(handler) {
  const calls = [];
  return {
    calls,
    send: async (command) => {
      calls.push(command);
      return handler(command, calls);
    },
    destroy() {},
  };
}
test('content retains the full gallery and legacy event; rejects active URLs and broken dates', () => {
  const data = initial();
  assert.equal(validateContent(data, config.publicBase), data);
  assert.equal(visibleContent(data).images.length, images.length);
  data.images[0].src = 'javascript:alert(1)';
  assert.throws(() => validateContent(data, config.publicBase));
  const invalid = initial();
  invalid.events[0].startDate = '2025-02-31';
  assert.throws(() => validateContent(invalid, config.publicBase));
  const video = initial();
  Object.assign(video.images[0], {
    src: config.publicBase + '/media/a.mp4',
    poster: config.publicBase + '/media/a.webp',
    type: 'video',
  });
  assert.doesNotThrow(() => validateContent(video, config.publicBase));
  video.images[0].poster = 'https://other.example/a.jpg';
  assert.throws(() => validateContent(video, config.publicBase));
});
test('R2 updates JSON conditionally, with no-store and no credential fields', async () => {
  const client = mock((command) =>
    command.constructor.name === 'GetObjectCommand'
      ? {
          Body: { transformToString: async () => JSON.stringify(initial()) },
          ETag: '"original"',
        }
      : { ETag: '"saved"' },
  );
  const store = makeR2Store(config, client);
  await store.read();
  await store.write({ ...initial(), revision: 1 });
  const input = client.calls[1].input;
  assert.equal(input.Key, CONTENT_KEY);
  assert.equal(input.IfMatch, '"original"');
  assert.equal(input.CacheControl, 'no-store');
  assert(!input.Body.includes('secretKey'));
  assert(!input.Body.includes('accessKey'));
});
test('only a missing content file permits initialization; access errors never become an empty site', async () => {
  for (const status of [403, 500]) {
    const store = makeR2Store(
      config,
      mock(() => {
        throw { $metadata: { httpStatusCode: status } };
      }),
    );
    await assert.rejects(() => store.read());
    await assert.rejects(() => store.write(initial()), /Read the current/);
  }
  const client = mock((command) => {
    if (command.constructor.name === 'GetObjectCommand')
      throw { name: 'NoSuchKey' };
    return { ETag: '"first"' };
  });
  const store = makeR2Store(config, client);
  assert.equal(await store.read(), null);
  await store.write(initial());
  assert.equal(client.calls[1].input.IfNoneMatch, '*');
});
test('a conflicting save does not silently overwrite remote content', async () => {
  const store = makeR2Store(
    config,
    mock((command) => {
      if (command.constructor.name === 'GetObjectCommand')
        return {
          Body: { transformToString: async () => JSON.stringify(initial()) },
          ETag: '"old"',
        };
      throw { $metadata: { httpStatusCode: 412 } };
    }),
  );
  await store.read();
  await assert.rejects(() => store.write(initial()), /changed elsewhere/);
});
test('malformed content or missing ETag fails before any write', async () => {
  for (const response of [
    { Body: { transformToString: async () => '{broken' }, ETag: 'x' },
    { Body: { transformToString: async () => JSON.stringify(initial()) } },
  ]) {
    const client = mock(() => response);
    const store = makeR2Store(config, client);
    await assert.rejects(() => store.read());
    assert.equal(client.calls.length, 1);
  }
});
test('large video is uploaded in bounded parts and completed in order', async () => {
  const client = mock(
    (command) =>
      ({
        CreateMultipartUploadCommand: { UploadId: 'upload' },
        UploadPartCommand: { ETag: '"part"' },
        CompleteMultipartUploadCommand: {},
      })[command.constructor.name] || {},
  );
  const store = makeR2Store(config, client),
    blob = new Blob([new Uint8Array(17 * 1024 * 1024)], { type: 'video/mp4' });
  const url = await store.upload(
    '140e4f90-b7e8-4758-8248-8ee647aca355',
    blob,
    'mp4',
  );
  assert(url.endsWith('.mp4'));
  assert.deepEqual(
    client.calls.map((c) => c.constructor.name),
    [
      'CreateMultipartUploadCommand',
      'UploadPartCommand',
      'UploadPartCommand',
      'UploadPartCommand',
      'CompleteMultipartUploadCommand',
    ],
  );
  assert(
    client.calls
      .filter((c) => c.constructor.name === 'UploadPartCommand')
      .every((c) => c.input.Body.length <= 8 * 1024 * 1024),
  );
});
test('failed multipart upload is aborted, never completed', async () => {
  const client = mock((command) => {
    if (command.constructor.name === 'CreateMultipartUploadCommand')
      return { UploadId: 'failed' };
    if (command.constructor.name === 'UploadPartCommand')
      throw Error('Offline');
    return {};
  });
  const store = makeR2Store(config, client);
  await assert.rejects(
    () =>
      store.upload(
        '140e4f90-b7e8-4758-8248-8ee647aca355',
        new Blob([new Uint8Array(17 * 1024 * 1024)]),
        'mp4',
      ),
    /Offline/,
  );
  assert.equal(
    client.calls.at(-1).constructor.name,
    'AbortMultipartUploadCommand',
  );
  assert(
    !client.calls.some(
      (c) => c.constructor.name === 'CompleteMultipartUploadCommand',
    ),
  );
});
test('R2 rejects insecure endpoints and malformed destinations', () => {
  assert.throws(() =>
    makeR2Store({ ...config, endpoint: 'https://attacker.example' }, {}),
  );
  assert.throws(() =>
    makeR2Store({ ...config, publicBase: 'http://media.example.com' }, {}),
  );
  assert.throws(() => makeR2Store({ ...config, bucket: '../other' }, {}));
});

test('editor stages media only in memory, uploads on Save, and keeps published content on upload failure', async () => {
  const { connect, disconnect, editorApi, snapshot, stageMedia } =
    await import('../src/local/editorSession.js');
  let uploads = 0,
    writes = 0,
    fail = true;
  const store = {
    origin: config.publicBase,
    read: async () => initial(),
    upload: async () => {
      uploads++;
      if (fail) throw Error('Upload failed');
      return config.publicBase + '/media/example.webp';
    },
    write: async () => {
      writes++;
    },
    close() {},
  };
  await connect(config, store);
  const image = stageMedia(new Blob(['image'], { type: 'image/webp' }));
  assert.equal(uploads, 0);
  assert.equal(writes, 0);
  const original = snapshot();
  const event = {
    ...original.events[0],
    title: 'Changed only on Save',
    images: [image],
  };
  await assert.rejects(
    () =>
      editorApi('events/' + event.id, {
        method: 'PUT',
        body: JSON.stringify(event),
      }),
    /Upload failed/,
  );
  assert.equal(writes, 0);
  assert.equal(snapshot().events[0].title, original.events[0].title);
  fail = false;
  const saved = await editorApi('events/' + event.id, {
    method: 'PUT',
    body: JSON.stringify(event),
  });
  assert.equal(writes, 1);
  assert.equal(
    saved.event.images[0].url,
    config.publicBase + '/media/example.webp',
  );
  assert.equal(saved.event.status, 'published');
  assert.equal(snapshot().revision, 1);
  disconnect();
  assert.equal(snapshot(), null);
  await assert.rejects(() => editorApi('events'), /Connect R2/);
});
