import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('04: changing exterior facade material leaves interior finishes untouched and persists across server save & reload', async ({
  page,
}) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page);
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  await page.getByTestId('facade-mat-select').selectOption('mat-facade-brick');
  await page.getByTestId('apply-facade-btn').click();

  const after = await page.evaluate(() =>
    window.__HS_TEST__!.getScene().walls.map((w) => ({ left: w.leftMaterialId, right: w.rightMaterialId })),
  );
  for (const w of after) {
    expect(w.left).toBe('mat-facade-brick');
    expect(w.right).toBe('mat-paint-white');
  }

  // Wait for server autosave to complete
  await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 10_000 });

  // Reload from backend and confirm exterior & interior finishes persisted
  await page.reload();
  await expect
    .poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.getMeshInfo('wall:wall-north'))))
    .toBe(true);

  const reloaded = await page.evaluate(() => {
    const w = window.__HS_TEST__!.getScene().walls.find((x) => x.id === 'wall-north')!;
    return { left: w.leftMaterialId, right: w.rightMaterialId };
  });
  expect(reloaded.left).toBe('mat-facade-brick');
  expect(reloaded.right).toBe('mat-paint-white');

  assertNoConsoleErrors();
});
