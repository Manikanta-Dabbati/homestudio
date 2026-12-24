import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('06: undo and redo edits across both 2D and 3D views', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await expect(page.getByTestId('pane-3d')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  const initialCount = await page.evaluate(() => window.__HS_TEST__!.getScene().walls.length);

  await page.getByTestId('tool-wall').click();
  const a = await page.evaluate(() => window.__HS_TEST__!.planToScreen(2, 2)!);
  const b = await page.evaluate(() => window.__HS_TEST__!.planToScreen(5, 2)!);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().walls.length))
    .toBe(initialCount + 1);
  const addedWallId = await page.evaluate(() => {
    const walls = window.__HS_TEST__!.getScene().walls;
    return walls[walls.length - 1].id;
  });

  await page.getByTestId('add-roof-btn').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().roofs.length))
    .toBe(1);

  await page.keyboard.press('Control+z');
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().roofs.length))
    .toBe(0);

  await page.keyboard.press('Control+z');
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().walls.length))
    .toBe(initialCount);
  await expect
    .poll(async () => page.evaluate((id) => window.__HS_TEST__?.getMeshInfo(`wall:${id}`), addedWallId))
    .toBeNull();

  await page.keyboard.press('Control+Shift+Z');
  await page.keyboard.press('Control+Shift+Z');
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().walls.length))
    .toBe(initialCount + 1);
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().roofs.length))
    .toBe(1);

  assertNoConsoleErrors();
});
