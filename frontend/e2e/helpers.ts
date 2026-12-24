import { expect, type Page } from '@playwright/test';
import { createStarterScene } from '../src/editor/store';

export function attachConsoleErrorGuard(page: Page): () => void {
  const errors: string[] = [];
  const onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  };
  const onPageError = (err: Error) => {
    errors.push(`pageerror: ${err.message}`);
  };
  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  return () => {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    expect(errors, `Unexpected browser errors:\n${errors.join('\n')}`).toEqual([]);
  };
}

export async function registerUserViaApi(
  page: Page,
  displayName = 'Test Architect',
): Promise<{ email: string; csrfToken: string }> {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@homestudio.test`;
  const csrfRes = await page.request.get('/api/auth/csrf');
  expect(csrfRes.ok()).toBe(true);
  const csrfData = (await csrfRes.json()) as { token: string };

  const regRes = await page.request.post('/api/auth/register', {
    headers: { 'X-XSRF-TOKEN': csrfData.token },
    data: { email, password: 'Password123!', displayName },
  });
  expect(regRes.status()).toBe(201);

  const csrfAfter = await page.request.get('/api/auth/csrf');
  const csrfAfterData = (await csrfAfter.json()) as { token: string };
  return { email, csrfToken: csrfAfterData.token };
}

export async function createStarterProjectViaApi(
  page: Page,
  csrfToken: string,
  name = 'E2E Starter House',
): Promise<string> {
  const starter = createStarterScene();
  starter.name = name;
  const res = await page.request.post('/api/projects', {
    headers: { 'X-XSRF-TOKEN': csrfToken },
    data: { name, scene: starter },
  });
  expect(res.status()).toBe(201);
  const detail = (await res.json()) as { id: string };
  return detail.id;
}

export async function openFreshStarterProject(
  page: Page,
  name = 'E2E Starter House',
): Promise<{ projectId: string; email: string; csrfToken: string }> {
  const { email, csrfToken } = await registerUserViaApi(page);
  const projectId = await createStarterProjectViaApi(page, csrfToken, name);
  await page.goto(`/projects/${projectId}`);
  await expect(page.getByTestId('pane-2d')).toBeVisible();
  return { projectId, email, csrfToken };
}
