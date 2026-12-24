import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('01: draw a closed 4x5m room and verify dimensions and 18.24 m² net area', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await page.getByTestId('mode-2d').click();
  await expect(page.getByTestId('plan-svg')).toBeVisible();

  await expect.poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.planToScreen(0, 0)))).toBe(true);

  await page.getByTestId('tool-room').click();

  // Draw a 4m x 5m room from (12, 2) to (16, 7) with 0.2m walls -> interior 3.8 x 4.8 = 18.24 m²
  const p1 = await page.evaluate(() => window.__HS_TEST__!.planToScreen(12, 2)!);
  const p2 = await page.evaluate(() => window.__HS_TEST__!.planToScreen(16, 7)!);

  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.mouse.move(p2.x, p2.y, { steps: 6 });
  await page.mouse.up();

  await expect(page.locator('[data-room-area="true"]', { hasText: '18.24 m²' })).toBeVisible();
  await expect(page.locator('[data-layer="dimensions"] text', { hasText: '4.00 m' }).first()).toBeVisible();
  await expect(page.locator('[data-layer="dimensions"] text', { hasText: '5.00 m' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Toggle unit system' }).click();
  await expect(page.locator('[data-room-area="true"]', { hasText: '196.3 ft²' })).toBeVisible();

  assertNoConsoleErrors();
});
