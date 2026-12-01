import {
  mkdir,
  readFile,
  writeFile,
  rename,
  unlink,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
const KEY =
  /^events\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function validObjectKey(key) {
  return typeof key === 'string' && KEY.test(key);
}
export async function createStorage(config, clientOverride = null) {
  if (config.storageDriver === 's3') {
    const {
      S3Client,
      PutObjectCommand,
      GetObjectCommand,
      DeleteObjectCommand,
    } = await import('@aws-sdk/client-s3');
    const client =
      clientOverride ||
      new S3Client({
        endpoint: config.s3Endpoint,
        region: config.s3Region,
        credentials: {
          accessKeyId: config.s3AccessKey,
          secretAccessKey: config.s3SecretKey,
        },
      });
    return {
      async put(key, bytes, options = {}) {
        if (!validObjectKey(key)) throw new Error('Invalid storage key');
        await client.send(
          new PutObjectCommand({
            Bucket: config.s3Bucket,
            Key: key,
            Body: bytes,
            ContentType: options.httpMetadata?.contentType,
          }),
        );
      },
      async get(key) {
        if (!validObjectKey(key)) return null;
        try {
          const object = await client.send(
            new GetObjectCommand({ Bucket: config.s3Bucket, Key: key }),
          );
          return { body: object.Body.transformToWebStream() };
        } catch (error) {
          if (
            error.$metadata?.httpStatusCode === 404 ||
            error.name === 'NoSuchKey'
          )
            return null;
          throw error;
        }
      },
      async delete(key) {
        if (!validObjectKey(key)) throw new Error('Invalid storage key');
        await client.send(
          new DeleteObjectCommand({ Bucket: config.s3Bucket, Key: key }),
        );
      },
      close() {
        client.destroy();
      },
    };
  }
  const root = config.storagePath;
  await mkdir(root, { recursive: true, mode: 0o700 });
  function file(key) {
    if (!validObjectKey(key)) throw new Error('Invalid storage key');
    return path.join(root, key);
  }
  return {
    async put(key, bytes) {
      const target = file(key);
      await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      const temporary = target + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
        await rename(temporary, target);
      } finally {
        await unlink(temporary).catch(() => {});
      }
    },
    async get(key) {
      if (!validObjectKey(key)) return null;
      try {
        return { body: await readFile(file(key)) };
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async delete(key) {
      await unlink(file(key)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    },
    close() {},
  };
}
