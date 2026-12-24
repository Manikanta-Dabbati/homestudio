import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('10: export a project file and import it back with deep scene equality', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page, 'Roundtrip House');

  // Make an edit so the scene has custom objects + material
  await page.getByTestId('facade-mat-select').selectOption('mat-facade-cedar');
  await page.getByTestId('apply-facade-btn').click();
  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-dining-table-6').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);

  const originalScene = await page.evaluate(() => window.__HS_TEST__!.getScene());

  // Export .homestudio.json via Export Modal
  await page.getByTestId('open-export-btn').click();
  await expect(page.getByTestId('export-modal')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-project-file-btn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('.homestudio.json');
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  await page.getByLabel('Close export modal').click();

  // Go to Dashboard and import the exported project file
  await page.getByTestId('back-dashboard-btn').click();
  await expect(page.getByTestId('import-project-input')).toBeAttached();
  await page.getByTestId('import-project-input').setInputFiles(filePath!);

  // Should navigate straight into the newly imported project
  await expect(page).toHaveURL(/\/projects\//);
  await expect(page.getByTestId('pane-2d')).toBeVisible();

  const importedScene = await page.evaluate(() => window.__HS_TEST__!.getScene());
  // Compare full scenes ignoring the newly assigned project id
  expect({ ...importedScene, id: 'ignored' }).toEqual({ ...originalScene, id: 'ignored' });

  // Also test rejecting an invalid project file on Dashboard
  await page.getByTestId('back-dashboard-btn').click();
  const badPath = `${filePath!}.bad.json`;
  fs.writeFileSync(badPath, JSON.stringify({ format: 'wrong', formatVersion: 99, scene: {} }), 'utf8');
  await page.getByTestId('import-project-input').setInputFiles(badPath);
  await expect(page.getByTestId('dashboard-error')).toContainText('Unsupported file format');

  assertNoConsoleErrors();
});
