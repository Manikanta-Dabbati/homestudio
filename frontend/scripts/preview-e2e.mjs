import { execSync, spawn } from 'node:child_process';

const env = { ...process.env, VITE_E2E: '1' };
console.log('[preview-e2e] Building frontend with VITE_E2E=1...');
execSync('npm run build', { stdio: 'inherit', env });

console.log('[preview-e2e] Starting vite preview on port 4173...');
const child = spawn('npm', ['run', 'preview'], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});

child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
