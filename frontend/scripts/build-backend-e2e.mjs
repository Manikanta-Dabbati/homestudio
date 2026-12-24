import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..', '..', 'backend');
const targetDir = path.join(backendDir, 'target');

const hasJar =
  fs.existsSync(targetDir) &&
  fs.readdirSync(targetDir).some((f) => f.startsWith('backend-') && f.endsWith('.jar') && !f.endsWith('.jar.original'));

if (process.env.SKIP_BACKEND_BUILD === '1' && hasJar) {
  console.log('[pree2e] Using existing backend jar.');
  process.exit(0);
}

const cmd = process.platform === 'win32' ? 'mvnw.cmd -q -DskipTests package' : './mvnw -q -DskipTests package';
console.log(`[pree2e] Building backend jar via ${cmd}...`);
execSync(cmd, { cwd: backendDir, stdio: 'inherit' });
