import { mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const command = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const cache = process.env.GRADLE_USER_HOME || path.resolve('.local/gradle'),
  user = path.resolve('.local/android-user');
mkdirSync(user, { recursive: true });
const keystore = path.join(user, 'debug.keystore');
if (!existsSync(keystore)) {
  const keytool = process.env.JAVA_HOME
    ? path.join(
        process.env.JAVA_HOME,
        'bin',
        process.platform === 'win32' ? 'keytool.exe' : 'keytool',
      )
    : 'keytool';
  const generated = spawnSync(
    keytool,
    [
      '-genkeypair',
      '-keystore',
      keystore,
      '-storepass',
      'android',
      '-keypass',
      'android',
      '-alias',
      'androiddebugkey',
      '-dname',
      'CN=Android Debug,O=Android,C=US',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
    ],
    { stdio: 'inherit' },
  );
  if (generated.status !== 0) process.exit(1);
}
const result = spawnSync(command, ['assembleDebug', '--no-daemon', '-PpurissaBuildTag='+Date.now()], {
  cwd: 'android',
  env: { ...process.env, GRADLE_USER_HOME: cache, ANDROID_USER_HOME: user },
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
