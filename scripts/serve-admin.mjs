import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve('admin-dist'),
  port = 8765;
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
};
const server = http.createServer(async (req, res) => {
  const host = req.headers.host;
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host)) {
    res.writeHead(403).end();
    return;
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405).end();
    return;
  }
  try {
    let name = decodeURIComponent(
      new URL(req.url, 'http://localhost').pathname,
    );
    if (name.includes('..') || name.includes('\\') || name.includes('\0'))
      throw Error();
    if (!path.extname(name) || name === '/') name = '/admin.html';
    const file = path.resolve(root, '.' + name);
    if (!file.startsWith(root + path.sep)) throw Error();
    const bytes = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('Purissa Local Admin: ' + url + ' (leave this window open)');
  if (process.platform === 'win32' && !process.env.PURISSA_NO_OPEN)
    spawn('cmd.exe', ['/c', 'start', '', url], {
      windowsHide: true,
      stdio: 'ignore',
    });
});
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? 'Port 8765 is already in use. Close the older local server first.'
      : e.message,
  );
  process.exitCode = 1;
});
