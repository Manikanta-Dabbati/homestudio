import { expect, test } from '@playwright/test';
import { createStarterProjectViaApi, registerUserViaApi } from './helpers';

test('12: cross-user access to another user’s project and versions returns 404', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const pageA = await ctxA.newPage();
  const userA = await registerUserViaApi(pageA, 'Owner A');
  const projectAId = await createStarterProjectViaApi(pageA, userA.csrfToken, 'Private A');

  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  const userB = await registerUserViaApi(pageB, 'Intruder B');

  const getRes = await pageB.request.get(`/api/projects/${projectAId}`);
  expect(getRes.status()).toBe(404);

  const patchRes = await pageB.request.patch(`/api/projects/${projectAId}`, {
    headers: { 'X-XSRF-TOKEN': userB.csrfToken },
    data: { name: 'Hijacked' },
  });
  expect(patchRes.status()).toBe(404);

  const delRes = await pageB.request.delete(`/api/projects/${projectAId}`, {
    headers: { 'X-XSRF-TOKEN': userB.csrfToken },
  });
  expect(delRes.status()).toBe(404);

  const verRes = await pageB.request.get(`/api/projects/${projectAId}/versions`);
  expect(verRes.status()).toBe(404);

  await ctxA.close();
  await ctxB.close();
});
