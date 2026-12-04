import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { validateContent } from '../contentModel.js';
export const CONTENT_KEY = 'site/content.json';
export function makeR2Store(config, override) {
  const endpoint = new URL(config.endpoint),
    publicBase = new URL(config.publicBase);
  if (
    endpoint.protocol !== 'https:' ||
    !/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/.test(endpoint.hostname) ||
    endpoint.pathname !== '/' ||
    endpoint.username ||
    endpoint.password
  )
    throw new Error('Use the R2 S3 endpoint from Cloudflare.');
  if (
    publicBase.protocol !== 'https:' ||
    publicBase.pathname !== '/' ||
    publicBase.username ||
    publicBase.password ||
    publicBase.search ||
    publicBase.hash
  )
    throw new Error('Use an HTTPS public media origin without a path.');
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(config.bucket))
    throw new Error('Invalid bucket name');
  const client =
    override ||
    new S3Client({
      endpoint: endpoint.origin,
      region: 'auto',
      credentials: {
        accessKeyId: config.accessKey,
        secretAccessKey: config.secretKey,
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  let etag;
  return {
    origin: publicBase.origin,
    async read() {
      try {
        const result = await client.send(
          new GetObjectCommand({ Bucket: config.bucket, Key: CONTENT_KEY }),
        );
        const value = await result.Body.transformToString();
        if (value.length > 8 * 1024 * 1024)
          throw new Error('Content file is too large');
        const document = validateContent(JSON.parse(value), publicBase.origin);
        etag = result.ETag;
        if (!etag)
          throw new Error(
            'R2 did not return an ETag. Expose ETag in bucket CORS.',
          );
        return document;
      } catch (error) {
        if (
          error.name === 'NoSuchKey' ||
          error.$metadata?.httpStatusCode === 404
        ) {
          etag = null;
          return null;
        }
        throw error;
      }
    },
    async upload(id, blob, extension) {
      if (!/^[a-f0-9-]{36}$/.test(id) || !['webp', 'mp4'].includes(extension))
        throw new Error('Invalid upload');
      const key = 'media/' + id + '.' + extension;
      const common = { Bucket: config.bucket, Key: key };
      if (blob.size <= 16 * 1024 * 1024) {
        await client.send(
          new PutObjectCommand({
            ...common,
            Body: new Uint8Array(await blob.arrayBuffer()),
            ContentType: blob.type,
            CacheControl: 'public, max-age=31536000, immutable',
          }),
        );
      } else {
        const { UploadId } = await client.send(
          new CreateMultipartUploadCommand({
            ...common,
            ContentType: blob.type,
            CacheControl: 'public, max-age=31536000, immutable',
          }),
        );
        try {
          const Parts = [];
          const chunk = 8 * 1024 * 1024;
          for (
            let offset = 0, part = 1;
            offset < blob.size;
            offset += chunk, part++
          ) {
            const result = await client.send(
              new UploadPartCommand({
                ...common,
                UploadId,
                PartNumber: part,
                Body: new Uint8Array(
                  await blob.slice(offset, offset + chunk).arrayBuffer(),
                ),
              }),
            );
            if (!result.ETag)
              throw new Error('Expose ETag in R2 CORS settings.');
            Parts.push({ ETag: result.ETag, PartNumber: part });
          }
          await client.send(
            new CompleteMultipartUploadCommand({
              ...common,
              UploadId,
              MultipartUpload: { Parts },
            }),
          );
        } catch (error) {
          await client
            .send(new AbortMultipartUploadCommand({ ...common, UploadId }))
            .catch(() => {});
          throw error;
        }
      }
      return publicBase.origin + '/' + key;
    },
    async write(document) {
      validateContent(document, publicBase.origin);
      if (etag === undefined)
        throw new Error('Read the current content before saving');
      try {
        const result = await client.send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: CONTENT_KEY,
            Body: JSON.stringify(document),
            ContentType: 'application/json; charset=utf-8',
            CacheControl: 'no-store',
            ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
          }),
        );
        etag = result.ETag;
        if (!etag) await this.read();
      } catch (error) {
        if (
          error.$metadata?.httpStatusCode === 412 ||
          error.$metadata?.httpStatusCode === 409
        )
          throw new Error(
            'Content changed elsewhere. Reconnect before saving; your current edits remain on screen.',
          );
        throw error;
      }
    },
    close() {
      client.destroy?.();
    },
  };
}
