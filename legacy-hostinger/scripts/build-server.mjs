import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
await mkdir('build', { recursive: true });
for (const folder of ['server', 'migrations', 'dist'])
  await cp(folder, path.join('build', folder), { recursive: true });
await mkdir('build/src/data', { recursive: true });
for (const file of ['imageDefaults.json', 'legacyEvent.json'])
  await cp('src/data/' + file, 'build/src/data/' + file);
await writeFile(
  'build/package.json',
  JSON.stringify({ private: true, type: 'module' }),
);
console.log(
  'Node runtime prepared in build/ (server, migrations, defaults and React assets).',
);
