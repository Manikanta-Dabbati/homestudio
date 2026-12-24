import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('05: place, rotate, and resize furniture offline with zero external network requests', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);
  const externalRequests: string[] = [];

  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith('http://localhost:') &&
      !url.startsWith('http://127.0.0.1:') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url);
    }
  });

  await openFreshStarterProject(page);
  await expect(page.getByTestId('pane-3d')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  await page.getByTestId('tool-furniture').click();
  await expect(page.getByTestId('catalog-panel')).toBeVisible();
  await page.getByTestId('catalog-search').fill('3-Seat Sofa');
  await page.getByTestId('place-sofa-3seat').click();

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);
  const objId = await page.evaluate(() => window.__HS_TEST__!.getScene().objects[0].id);

  await expect
    .poll(async () => page.evaluate((id) => Boolean(window.__HS_TEST__?.getMeshInfo(`object:${id}`)), objId))
    .toBe(true);

  const beforeBox = await page.evaluate((id) => window.__HS_TEST__!.getMeshInfo(`object:${id}`)!.bbox, objId);

  const widthInput = page.getByTestId('obj-width-input');
  await widthInput.fill('3');
  await widthInput.press('Enter');

  await expect
    .poll(async () =>
      page.evaluate((id) => {
        const info = window.__HS_TEST__!.getMeshInfo(`object:${id}`)!;
        return info.bbox.max[0] - info.bbox.min[0];
      }, objId),
    )
    .toBeCloseTo(3.0, 1);

  await page.getByTestId('tool-select').click();
  await page.keyboard.press('.');
  await page.keyboard.press('.');
  await page.keyboard.press('.');

  const rot = await page.evaluate(
    (id) => window.__HS_TEST__!.getScene().objects.find((o) => o.id === id)!.rotationDeg,
    objId,
  );
  expect(rot).toBeCloseTo(45, 2);

  const afterBox = await page.evaluate((id) => window.__HS_TEST__!.getMeshInfo(`object:${id}`)!.bbox, objId);
  expect(afterBox.max[2] - afterBox.min[2]).toBeGreaterThan(beforeBox.max[2] - beforeBox.min[2] + 0.5);

  expect(externalRequests).toEqual([]);
  assertNoConsoleErrors();
});
