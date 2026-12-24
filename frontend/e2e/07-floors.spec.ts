import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('07: switch floors and verify object ownership and floor isolation visibility', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await expect(page.getByTestId('pane-3d')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  const groundFloorId = await page.evaluate(() => window.__HS_TEST__!.getScene().floors[0].id);

  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-coffee-table').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);
  const groundObjId = await page.evaluate(() => window.__HS_TEST__!.getScene().objects[0].id);

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('add-floor-btn')).toBeVisible();
  await page.getByTestId('add-floor-btn').click();

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().floors.length))
    .toBe(2);
  const upperFloorId = await page.evaluate(() => window.__HS_TEST__!.getScene().floors[1].id);

  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-bed-queen').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(2);

  const objs = await page.evaluate(() => window.__HS_TEST__!.getScene().objects);
  const groundObj = objs.find((o) => o.id === groundObjId)!;
  const upperObj = objs.find((o) => o.id !== groundObjId)!;
  expect(groundObj.floorId).toBe(groundFloorId);
  expect(upperObj.floorId).toBe(upperFloorId);

  await expect(page.locator(`[data-entity-type="object"][data-entity-id="${upperObj.id}"]`)).toBeVisible();
  await expect(page.locator(`[data-entity-type="object"][data-entity-id="${groundObj.id}"]`)).toHaveCount(0);

  await page.getByLabel('Floor visibility').selectOption('active');
  await expect
    .poll(async () => page.evaluate((id) => Boolean(window.__HS_TEST__?.getMeshInfo(`object:${id}`)), upperObj.id))
    .toBe(true);
  await expect
    .poll(async () => page.evaluate((id) => window.__HS_TEST__?.getMeshInfo(`object:${id}`), groundObj.id))
    .toBeNull();

  await page.getByLabel('Floor:').selectOption(groundFloorId);
  await expect
    .poll(async () => page.evaluate((id) => Boolean(window.__HS_TEST__?.getMeshInfo(`object:${id}`)), groundObj.id))
    .toBe(true);
  await expect
    .poll(async () => page.evaluate((id) => window.__HS_TEST__?.getMeshInfo(`object:${id}`), upperObj.id))
    .toBeNull();

  assertNoConsoleErrors();
});
