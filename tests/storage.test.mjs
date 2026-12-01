import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../server/storage.js';
test('S3-compatible adapter handles private objects and missing keys', async () => {
  const objects = new Map(),
    commands = [];
  const client = {
    async send(command) {
      commands.push(command);
      const input = command.input;
      if (command.constructor.name === 'PutObjectCommand') {
        objects.set(input.Key, {
          bytes: new Uint8Array(input.Body),
          mime: input.ContentType,
        });
        return {};
      }
      if (command.constructor.name === 'GetObjectCommand') {
        const object = objects.get(input.Key);
        if (!object) {
          const error = new Error('missing');
          error.name = 'NoSuchKey';
          throw error;
        }
        return {
          Body: {
            transformToWebStream: () =>
              new ReadableStream({
                start(controller) {
                  controller.enqueue(object.bytes);
                  controller.close();
                },
              }),
          },
        };
      }
      if (command.constructor.name === 'DeleteObjectCommand') {
        objects.delete(input.Key);
        return {};
      }
      throw new Error('Unexpected command');
    },
    destroy() {},
  };
  const storage = await createStorage(
    {
      storageDriver: 's3',
      s3Endpoint: 'https://example.invalid',
      s3Region: 'auto',
      s3Bucket: 'private-images',
      s3AccessKey: 'test',
      s3SecretKey: 'test',
    },
    client,
  );
  const key = 'events/140e4f90-b7e8-4758-8248-8ee647aca355',
    bytes = Uint8Array.from([1, 2, 3]);
  assert.equal(await storage.get(key), null);
  await storage.put(key, bytes, {
    httpMetadata: { contentType: 'image/webp' },
  });
  assert.equal(commands.at(-1).input.ACL, undefined);
  assert.equal(commands.at(-1).input.Bucket, 'private-images');
  assert.equal(commands.at(-1).input.ContentType, 'image/webp');
  assert.deepEqual(
    new Uint8Array(
      await new Response((await storage.get(key)).body).arrayBuffer(),
    ),
    bytes,
  );
  await storage.delete(key);
  assert.equal(await storage.get(key), null);
  await assert.rejects(
    () => storage.put('../secret', bytes),
    /Invalid storage key/,
  );
  storage.close();
});
