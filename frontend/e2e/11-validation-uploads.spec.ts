import { expect, test } from '@playwright/test';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('11: reject invalid geometry with toast + unchanged state and reject unsafe uploads', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  const { csrfToken, projectId } = await openFreshStarterProject(page);
  await page.getByTestId('mode-2d').click();
  await expect.poll(async () => page.evaluate(() => Boolean(window.__HS_TEST__?.planToScreen(0, 0)))).toBe(true);

  const initialWallCount = await page.evaluate(() => window.__HS_TEST__!.getScene().walls.length);

  // 1. Attempt zero-length wall -> toast error + unchanged state
  await page.getByTestId('tool-wall').click();
  const pt = await page.evaluate(() => window.__HS_TEST__!.planToScreen(13, 13)!);
  await page.mouse.click(pt.x, pt.y);

  await expect(page.getByTestId('toast-container')).toContainText('at least 0.10 m');
  expect(await page.evaluate(() => window.__HS_TEST__!.getScene().walls.length)).toBe(initialWallCount);

  // 2. Place a valid door on wall-north (6m long), then attempt invalid width (8m > wall length)
  await page.getByTestId('tool-door').click();
  const wallPt = await page.evaluate(() => window.__HS_TEST__!.planToScreen(7, 4)!);
  await page.mouse.click(wallPt.x, wallPt.y);

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().openings.length))
    .toBe(1);

  const widthInput = page.getByTestId('opening-width-input');
  await expect(widthInput).toBeVisible();
  await widthInput.fill('8');
  await widthInput.press('Enter');

  await expect(page.getByTestId('toast-container')).toContainText('fit within wall margins');
  const openingWidth = await page.evaluate(() => window.__HS_TEST__!.getScene().openings[0].width);
  expect(openingWidth).toBeCloseTo(0.9, 3);

  // 3. Reject unsafe uploads: fake .glb and .svg image return 422
  const fakeGlbRes = await page.request.post('/api/assets', {
    headers: { 'X-XSRF-TOKEN': csrfToken },
    multipart: {
      kind: 'GLB',
      projectId,
      file: {
        name: 'malicious.glb',
        mimeType: 'model/gltf-binary',
        buffer: Buffer.from('not-a-valid-glb-binary'),
      },
    },
  });
  expect(fakeGlbRes.status()).toBe(422);

  const svgRes = await page.request.post('/api/assets', {
    headers: { 'X-XSRF-TOKEN': csrfToken },
    multipart: {
      kind: 'IMAGE',
      projectId,
      file: {
        name: 'xss.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      },
    },
  });
  expect(svgRes.status()).toBe(422);

  assertNoConsoleErrors();
});
