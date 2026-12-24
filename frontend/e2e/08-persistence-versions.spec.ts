import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('08: save, reload, duplicate project, save version, edit, compare, and restore', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  const { projectId } = await openFreshStarterProject(page, 'Milestone 5 Villa');
  await expect(page.getByTestId('save-status')).toHaveText('Saved');

  // Save named version v1 (4 walls, 0 objects)
  await page.getByTestId('open-versions-btn').click();
  await expect(page.getByTestId('versions-modal')).toBeVisible();
  await page.getByTestId('version-name-input').fill('Baseline Layout');
  await page.getByTestId('save-version-btn').click();
  await expect(page.getByTestId('versions-modal')).toContainText('Baseline Layout');

  // Close versions modal, add a sofa object, and wait for autosave
  await page.getByRole('button', { name: 'Close versions' }).click();
  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-sofa-3seat').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);
  await expect(page.getByTestId('save-status')).toHaveText('Saved', { timeout: 10_000 });

  // Reload page and confirm sofa persisted on backend
  await page.reload();
  await expect(page.getByTestId('pane-2d')).toBeVisible();
  expect(await page.evaluate(() => window.__HS_TEST__!.getScene().objects.length)).toBe(1);

  // Open versions, compare Baseline vs Current, then restore Baseline
  await page.getByTestId('open-versions-btn').click();
  await page.getByTestId('compare-versions-btn').click();
  await expect(page.getByTestId('versions-modal')).toContainText('Objects: +1');

  const restoreBtn = page.locator('[data-testid^="restore-version-"]').first();
  await restoreBtn.click();

  // Verify scene reverted to 0 objects AND automatic "Before restore" safety version was created
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(0);
  await expect(page.getByTestId('versions-modal')).toContainText('Before restore');
  await page.getByRole('button', { name: 'Close versions' }).click();

  // Navigate to Dashboard and duplicate the project
  await page.getByTestId('back-dashboard-btn').click();
  await expect(page.getByTestId(`project-card-${projectId}`)).toBeVisible();
  await page.getByTestId(`dup-project-${projectId}`).click();
  await expect(page.getByText('Milestone 5 Villa (Copy)')).toBeVisible();

  assertNoConsoleErrors();
});
