import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('03: placing a door and window cuts real 3D wall openings verified via raycast', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await expect(page.getByTestId('pane-3d')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  await page.getByTestId('tool-door').click();
  const doorScreen = await page.evaluate(() => window.__HS_TEST__!.planToScreen(6, 4)!);
  await page.mouse.click(doorScreen.x, doorScreen.y);

  await page.getByTestId('tool-window').click();
  const winScreen = await page.evaluate(() => window.__HS_TEST__!.planToScreen(8.5, 4)!);
  await page.mouse.click(winScreen.x, winScreen.y);

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().openings.length))
    .toBe(2);

  const { doorX, winX } = await page.evaluate(() => {
    const s = window.__HS_TEST__!.getScene();
    const door = s.openings.find((o) => o.type === 'door')!;
    const win = s.openings.find((o) => o.type === 'window')!;
    const wall = s.walls.find((w) => w.id === 'wall-north')!;
    return { doorX: wall.start.x + door.offset, winX: wall.start.x + win.offset };
  });

  await expect
    .poll(async () => page.evaluate((x) => window.__HS_TEST__!.raycastWall('wall-north', x, 4, 1.0), doorX))
    .toBe(false);
  await expect
    .poll(async () => page.evaluate((x) => window.__HS_TEST__!.raycastWall('wall-north', x, 4, 1.5), winX))
    .toBe(false);
  expect(await page.evaluate((x) => window.__HS_TEST__!.raycastWall('wall-north', x, 4, 0.4), winX)).toBe(true);
  expect(await page.evaluate(() => window.__HS_TEST__!.raycastWall('wall-north', 4.6, 4, 1.2))).toBe(true);

  assertNoConsoleErrors();
});
