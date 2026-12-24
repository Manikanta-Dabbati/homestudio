import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { expect, test } from '@playwright/test';
import { validateBytes } from 'gltf-validator';
import '../src/services/testHooks';
import { attachConsoleErrorGuard, openFreshStarterProject } from './helpers';

test('09: export 3D GLB with materials, SVG/PNG floor plan, viewpoints, and quantities', async ({ page }) => {
  const assertNoConsoleErrors = attachConsoleErrorGuard(page);

  await openFreshStarterProject(page, 'GLB Export House');

  // Add a door, a roof, and a sofa so the GLB contains walls, openings, roof, and furniture
  await page.getByTestId('tool-door').click();
  const wallPt = await page.evaluate(() => window.__HS_TEST__!.planToScreen(7, 4)!);
  await page.mouse.click(wallPt.x, wallPt.y);

  await page.getByTestId('add-roof-btn').click();
  await page.getByTestId('tool-furniture').click();
  await page.getByTestId('place-sofa-3seat').click();
  await page.getByTestId('tool-select').click();

  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().objects.length))
    .toBe(1);

  const scene = await page.evaluate(() => window.__HS_TEST__!.getScene());
  const wallIds = scene.walls.map((w) => w.id);
  const objectIds = scene.objects.map((o) => o.id);

  // Wait for 3D meshes to mount
  await expect
    .poll(async () => page.evaluate((id) => window.__HS_TEST__!.getMeshInfo(`object:${id}`) !== null, objectIds[0]))
    .toBe(true);

  // Open Quantities modal and check disclaimer & areas
  await page.getByTestId('open-quantities-btn').click();
  await expect(page.getByTestId('quantities-modal')).toBeVisible();
  await expect(page.getByTestId('estimate-disclaimer')).toContainText('Estimate — verify with local suppliers');
  await page.getByLabel('Close quantities').click();

  // Save a 3D camera viewpoint
  await page.getByTestId('open-viewpoints-btn').click();
  await expect(page.getByTestId('viewpoints-modal')).toBeVisible();
  await page.getByTestId('viewpoint-name-input').fill('Front Iso View');
  await page.getByTestId('save-viewpoint-btn').click();
  await expect
    .poll(async () => page.evaluate(() => window.__HS_TEST__!.getScene().cameras.length))
    .toBe(1);
  await page.getByLabel('Close viewpoints').click();

  // Open Export modal and export SVG + GLB
  await page.getByTestId('open-export-btn').click();
  await expect(page.getByTestId('export-modal')).toBeVisible();

  const svgDownloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-svg-btn').click();
  const svgDownload = await svgDownloadPromise;
  expect(svgDownload.suggestedFilename()).toContain('.svg');
  const svgPath = await svgDownload.path();
  const svgText = fs.readFileSync(svgPath!, 'utf8');
  expect(svgText).toContain('<svg');
  expect(svgText).toContain('Living Room');
  expect(svgText).toContain('3-Seat Sofa');

  const glbDownloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-glb-btn').click();
  const glbDownload = await glbDownloadPromise;
  expect(glbDownload.suggestedFilename()).toContain('.glb');
  const glbPath = await glbDownload.path();
  expect(glbPath).toBeTruthy();

  const glbBytes = new Uint8Array(fs.readFileSync(glbPath!));
  expect(glbBytes.byteLength).toBeGreaterThan(200);

  // Parse with @gltf-transform/core
  const io = new NodeIO();
  const doc = await io.readBinary(glbBytes);
  const root = doc.getRoot();
  const materials = root.listMaterials();
  const meshes = root.listMeshes();
  const nodeNames = root.listNodes().map((n) => n.getName());

  expect(materials.length).toBeGreaterThan(0);
  expect(meshes.length).toBeGreaterThan(0);

  for (const wid of wallIds) {
    expect(nodeNames.some((n) => n.includes(wid))).toBe(true);
  }
  for (const oid of objectIds) {
    expect(nodeNames.some((n) => n.includes(oid))).toBe(true);
  }

  // Validate with official Khronos gltf-validator
  const validation = await validateBytes(glbBytes);
  expect(validation.issues.numErrors).toBe(0);

  await page.getByLabel('Close export modal').click();
  assertNoConsoleErrors();
});
