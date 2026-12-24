import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('02: moving a wall in 2D updates both the 2D SVG and 3D mesh immediately', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await expect(page.getByTestId('pane-3d')).toBeVisible();

  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  const beforeMesh = await page.evaluate(() => window.__HS_TEST__!.getMeshInfo('wall:wall-north')!);
  const beforeSvgPoints = await page
    .locator('[data-entity-type="wall"][data-entity-id="wall-north"] polygon')
    .getAttribute('points');

  const startPt = await page.evaluate(() => window.__HS_TEST__!.planToScreen(7, 4)!);
  const endPt = await page.evaluate(() => window.__HS_TEST__!.planToScreen(7, 5.5)!);

  await page.mouse.move(startPt.x, startPt.y);
  await page.mouse.down();
  await page.mouse.move(endPt.x, endPt.y, { steps: 6 });
  await page.mouse.up();

  const updatedWall = await page.evaluate(() =>
    window.__HS_TEST__!.getScene().walls.find((w) => w.id === 'wall-north'),
  );
  expect(updatedWall?.start.y).toBeCloseTo(5.5, 2);

  const afterSvgPoints = await page
    .locator('[data-entity-type="wall"][data-entity-id="wall-north"] polygon')
    .getAttribute('points');
  expect(afterSvgPoints).not.toBe(beforeSvgPoints);

  await expect
    .poll(async () => {
      const info = await page.evaluate(() => window.__HS_TEST__!.getMeshInfo('wall:wall-north')!);
      return info.bbox.min[2] - beforeMesh.bbox.min[2];
    })
    .toBeCloseTo(1.5, 1);

  assertNoConsoleErrors();
});
