import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendTargetDir = path.resolve(__dirname, '..', 'backend', 'target');

function findBackendJar(): string {
  if (fs.existsSync(backendTargetDir)) {
    const jar = fs
      .readdirSync(backendTargetDir)
      .find((f) => f.startsWith('backend-') && f.endsWith('.jar') && !f.endsWith('.jar.original'));
    if (jar) return path.join(backendTargetDir, jar);
  }
  return path.join(backendTargetDir, 'backend-0.1.0-SNAPSHOT.jar');
}

const backendJar = findBackendJar();
const skipBackendServer = process.env.E2E_NO_BACKEND === '1';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
  webServer: [
    ...(skipBackendServer
      ? []
      : [
          {
            command: `java -jar "${backendJar}" --spring.profiles.active=e2e --server.port=8081`,
            url: 'http://localhost:8081/actuator/health',
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
          },
        ]),
    {
      command: 'node scripts/preview-e2e.mjs',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
