import { createInterface } from 'node:readline/promises';
export async function promptText(question) {
  const io = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await io.question(question)).trim();
  } finally {
    io.close();
  }
}
export async function promptSecret(question) {
  if (!process.stdin.isTTY)
    throw new Error(
      'Use an interactive terminal for password entry, or set the documented process environment variable',
    );
  process.stdout.write(question);
  const input = process.stdin;
  input.setRawMode(true);
  input.resume();
  input.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let value = '';
    const cleanup = () => {
      input.off('data', data);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    const data = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Cancelled'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b')
          value = value.slice(0, -1);
        else if (character >= ' ') value += character;
      }
    };
    input.on('data', data);
  });
}
