import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { openFreshStarterProject } from './helpers';

test('13: recover unsaved work after an interrupted save PUT and page reload', async ({ page }) => {
  const unexpectedErrors: string[] = [];
  page.on('pageerror', (err) => unexpectedErrors.push(err.message));

  const { projectId } = await openFreshStarterProject(page, 'Crash Recovery House');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');

  // Intercept and abort the save PUT to simulate network drop / crash
  await page.route(`**/api/projects/${projectId}/scene`, (route) => route.abort('failed'));

  // Make an edit (place a dining table)
  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-dining-table-6').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);

  // Autosave runs after 1.5s, writes draft journal, PUT aborts -> chip shows Save failed
  await expect(page.getByTestId('save-status')).toHaveText('Save failed', { timeout: 10_000 });

  // Restore network and reload page
  await page.unroute(`**/api/projects/${projectId}/scene`);
  await page.reload();

  // Recovery banner MUST appear because draft journal survived
  await expect(page.getByTestId('recovery-banner')).toBeVisible();
  expect(await page.evaluate(() => window.__HS_TEST__!.getScene().objects.length)).toBe(0);

  // Click Recover -> unsaved dining table returns and autosaves cleanly to server
  await page.getByTestId('recover-draft-btn').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);
  await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 10_000 });

  // Reload once more -> no recovery banner and dining table is permanently saved
  await page.reload();
  await expect(page.getByTestId('pane-2d')).toBeVisible();
  await expect(page.getByTestId('recovery-banner')).toHaveCount(0);
  expect(await page.evaluate(() => window.__HS_TEST__!.getScene().objects.length)).toBe(1);

  expect(unexpectedErrors).toEqual([]);
});
