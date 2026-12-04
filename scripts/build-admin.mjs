import { copyFile } from 'node:fs/promises';
await copyFile('admin-dist/admin.html', 'admin-dist/index.html');
