import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { promptText, promptSecret } from './prompts.mjs';
const username =
  (await promptText('Admin username [purissa_admin]: ')) || 'purissa_admin';
if (!/^[a-zA-Z0-9_-]{3,64}$/.test(username))
  throw new Error('Use 3–64 letters, digits, underscores or hyphens');
const password = await promptSecret(
  'New password (12+ characters; input hidden): ',
);
if (
  password.length < 12 ||
  password.length > 128 ||
  password.trim() !== password
)
  throw new Error('Use 12–128 characters with no leading/trailing spaces');
if (password !== (await promptSecret('Repeat password: ')))
  throw new Error('Passwords do not match');
const salt = randomBytes(16);
console.log(
  'Copy these values to Hostinger Environment Variables. Do not commit them.',
);
console.log('ADMIN_USERNAME=' + username);
console.log(
  'ADMIN_PASSWORD_HASH=pbkdf2-sha256$600000$' +
    salt.toString('hex') +
    '$' +
    pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex'),
);
console.log('ADMIN_RATE_KEY=' + randomBytes(32).toString('hex'));
