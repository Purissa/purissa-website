import { exportLegacy } from '../server/legacy-export.js';
import { promptText, promptSecret } from './prompts.mjs';
const source =
  process.env.SITES_SOURCE_ORIGIN ||
  (await promptText('Existing Sites origin (https://...): '));
const output = process.argv[process.argv.indexOf('--out') + 1];
if (!process.argv.includes('--out') || !output)
  throw new Error('Use --out /absolute/new-backup-folder');
const username =
    process.env.SITES_ADMIN_USERNAME ||
    (await promptText('Existing admin username: ')),
  password =
    process.env.SITES_ADMIN_PASSWORD ||
    (await promptSecret('Existing admin password (hidden): '));
console.log(
  JSON.stringify(
    await exportLegacy({
      source,
      username,
      password,
      output,
      gateToken: process.env.SITES_GATE_TOKEN,
    }),
    null,
    2,
  ),
);
console.log(
  'Export excludes sessions, secrets, and unreferenced/staged uploads. Pause admin edits during export.',
);
