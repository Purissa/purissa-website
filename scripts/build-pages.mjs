const base = process.env.VITE_BASE_PATH || '/';
import {
  mkdir,
  copyFile,
  writeFile,
  readFile,
  readdir,
} from 'node:fs/promises';
import path from 'node:path';
import { validateContent } from '../src/contentModel.js';
if (!/^\/[a-zA-Z0-9_/-]*$/.test(base) || !base.endsWith('/'))
  throw new Error('Invalid VITE_BASE_PATH');
const domain = process.env.SITE_DOMAIN || '';
if (domain && domain !== 'purissa-sakyant.id')
  throw new Error('Unexpected custom domain');
if (domain && base !== '/')
  throw new Error('A custom domain requires VITE_BASE_PATH=/');
const index = await readFile('dist/index.html', 'utf8');
const pageHtml = (route) =>
  domain
    ? index.replace(
        '</head>',
        `<link rel="canonical" href="https://${domain}${route}"></head>`,
      )
    : index;
await writeFile('dist/index.html', pageHtml('/'));
for (const route of ['sak-yant', 'gallery', 'events', 'faq', 'socials']) {
  await mkdir('dist/' + route, { recursive: true });
  await writeFile('dist/' + route + '/index.html', pageHtml('/' + route));
  await writeFile('dist/' + route + '.html', pageHtml('/' + route));
}
await copyFile('dist/index.html', 'dist/404.html');
if (domain) await writeFile('dist/CNAME', domain + '\n');
await writeFile('dist/.nojekyll', '');
// No editor or credential-handling code may ship with the public site.
async function check(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const f = path.join(dir, entry.name);
    if (entry.isDirectory()) await check(f);
    else if (f.endsWith('.js')) {
      const text = await readFile(f, 'utf8');
      if (
        /secretAccessKey|S3Client|Local Admin|Simpan draft|local-editor/.test(
          text,
        )
      )
        throw new Error('Admin code leaked into public build: ' + f);
    }
  }
}
await check('dist');
console.log(
  'GitHub Pages routes prepared; public bundle contains no editor or upload credentials.',
);

const bundled = validateContent(
  JSON.parse(await readFile('dist/site/content.json', 'utf8')),
  'https://bundled.invalid',
);
if (bundled.events.some((e) => e.status !== 'published'))
  throw new Error('Only published events belong in public/site/content.json');
for (const item of [
  ...bundled.images,
  ...bundled.events.flatMap((e) => e.images),
]) {
  for (const src of [item.src || item.url, item.poster].filter(Boolean)) {
    if (!src.startsWith('/assets/'))
      throw new Error('Temporary launch media must be bundled: ' + src);
    await readFile(path.join('dist', src.slice(1)));
  }
}
console.log('Bundled content and every referenced media file verified.');
