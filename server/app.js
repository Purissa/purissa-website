import { importOnce } from './backup.js';
import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { handleApi, handleMedia } from './api.js';
import { openDatabase, migrate } from './database.js';
import { createStorage } from './storage.js';
import { inside } from './config.js';
export const CSP =
  "default-src 'self'; script-src 'self' https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://www.facebook.com; connect-src 'self' https://www.facebook.com https://connect.facebook.net; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};
function secure(response, pathname, production) {
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', CSP);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('X-Frame-Options', 'DENY');
  if (production) headers.set('Strict-Transport-Security', 'max-age=31536000');
  if (pathname.startsWith('/admin-room') || pathname.startsWith('/api/')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(response.body, { status: response.status, headers });
}
function clientIp(request, config) {
  const remote = request.socket.remoteAddress || 'unknown';
  if (!config.proxyHops) return remote;
  const chain = (request.headers['x-forwarded-for'] || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  chain.push(remote);
  return chain[Math.max(0, chain.length - 1 - config.proxyHops)] || remote;
}
export async function createApp(config) {
  const db = await openDatabase(config);
  let storage;
  try {
    await migrate(db, config.root);
    storage = await createStorage(config);
    if (config.initialImportDir)
      await importOnce(db, storage, config.initialImportDir);
  } catch (error) {
    await db.close();
    throw error;
  }
  const env = {
    DB: db,
    BUCKET: storage,
    ADMIN_USERNAME: config.adminUsername,
    ADMIN_PASSWORD_HASH: config.adminHash,
    ADMIN_RATE_KEY: config.rateKey,
    PUBLIC_ORIGIN: config.origin,
    LOCAL_DEV: config.production ? 'false' : 'true',
  };
  const dist = path.join(config.root, 'dist');
  async function dispatch(request) {
    const url = new URL(request.url);
    let response;
    try {
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await db.prepare('SELECT 1 AS ok').first();
        response = new Response(JSON.stringify({ ok: true }), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
          },
        });
      } else if (url.pathname.startsWith('/api/'))
        response = await handleApi(request, env);
      else if (url.pathname.startsWith('/media/'))
        response = await handleMedia(request, env);
      else if (!['GET', 'HEAD'].includes(request.method))
        response = new Response('Method not allowed', { status: 405 });
      else {
        let pathname;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          return secure(
            new Response('Invalid path', { status: 400 }),
            url.pathname,
            config.production,
          );
        }
        if (
          pathname.split('/').some((part) => part.startsWith('.')) ||
          pathname.includes('\\') ||
          pathname.includes('\0')
        )
          response = new Response('Not found', { status: 404 });
        else {
          const target = path.resolve(dist, '.' + pathname);
          let asset = inside(dist, target) ? target : null;
          let info = asset ? await stat(asset).catch(() => null) : null;
          if (!info?.isFile()) {
            if (!path.extname(pathname)) asset = path.join(dist, 'index.html');
            else asset = null;
          }
          if (!asset) response = new Response('Not found', { status: 404 });
          else {
            const bytes = await readFile(asset).catch(() => null);
            const type =
              types[path.extname(asset)] || 'application/octet-stream';
            response = bytes
              ? new Response(request.method === 'HEAD' ? null : bytes, {
                  headers: {
                    'Content-Type': type,
                    'Cache-Control': type.startsWith('text/html')
                      ? 'no-store'
                      : 'public, max-age=3600',
                  },
                })
              : new Response('Build the frontend before starting the app', {
                  status: 503,
                });
          }
        }
      }
    } catch (error) {
      console.error('Request failed:', error.name);
      response = new Response('Temporarily unavailable', { status: 503 });
    }
    return secure(response, url.pathname, config.production);
  }
  const server = http.createServer(async (incoming, outgoing) => {
    try {
      const requestPath = incoming.url || '/';
      if (!requestPath.startsWith('/') || requestPath.startsWith('//')) {
        outgoing.writeHead(400);
        outgoing.end();
        return;
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (
          [
            'host',
            'cf-connecting-ip',
            'x-purissa-client-ip',
            'x-forwarded-host',
            'x-forwarded-proto',
          ].includes(name) ||
          value === undefined
        )
          continue;
        if (Array.isArray(value))
          for (const item of value) headers.append(name, item);
        else headers.set(name, value);
      }
      headers.set('X-Purissa-Client-IP', clientIp(incoming, config));
      const controller = new AbortController();
      incoming.on('aborted', () => controller.abort());
      const request = new Request(new URL(requestPath, config.origin), {
        method: incoming.method,
        headers,
        signal: controller.signal,
        ...(!['GET', 'HEAD'].includes(incoming.method)
          ? { body: Readable.toWeb(incoming), duplex: 'half' }
          : {}),
      });
      const response = await dispatch(request);
      outgoing.statusCode = response.status;
      for (const [name, value] of response.headers)
        outgoing.setHeader(name, value);
      if (response.body && incoming.method !== 'HEAD')
        await pipeline(Readable.fromWeb(response.body), outgoing);
      else outgoing.end();
    } catch (error) {
      if (!outgoing.headersSent) {
        outgoing.writeHead(400, {
          'Content-Type': 'text/plain',
          'Cache-Control': 'no-store',
        });
        outgoing.end('Request could not be completed');
      } else outgoing.destroy();
    }
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.maxHeadersCount = 80;
  return {
    server,
    db,
    storage,
    dispatch,
    async listen() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, resolve);
      });
      return server.address();
    },
    async close() {
      if (server.listening)
        await new Promise((resolve) => {
          server.close(resolve);
          server.closeIdleConnections();
        });
      storage.close();
      await db.close();
    },
  };
}
