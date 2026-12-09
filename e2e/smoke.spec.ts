import { test, expect } from './fixtures';

test('the extension loads and the welcome page offers both roles', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/welcome.html`);
  await expect(page.getByRole('heading', { name: 'Welcome to Family Spaces for Claude' })).toBeVisible();
  await expect(page.getByText("I'm the Owner")).toBeVisible();
});

test('the settings page says it is not set up yet', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.getByText('Not set up on this browser yet.')).toBeVisible();
});

test('options page with a seeded owner config and cached family shows the Members table', async ({ context, extensionId }) => {
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const now = '2026-12-08T10:00:00.000Z';
  const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
  const family = {
    schema: 'claude-family/owner', v: 1,
    family: { ownerName: 'Alex', status: 'active', createdAt: now, endedAt: null },
    members: [{ id: 'm-00000001', name: 'Sam', status: 'active', addedAt: now, deactivatedAt: null }],
    projects: [{ projectId: P1, name: "Sam's space", status: 'active', sharedAt: now, deactivatedAt: null, access: [{ memberId: 'm-00000001', status: 'active', grantedAt: now, deactivatedAt: null }] }],
    activity: [{ id: 'a-00000001', at: now, action: 'family.created', refs: {} }],
    updatedAt: now,
  };
  await worker.evaluate(async (fam) => {
    await chrome.storage.local.set({ role: 'owner', ownerName: 'Alex', familyId: 'fam1', browserId: 'b', agreedAt: 't', family: fam });
  }, family);
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html#members`);
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('cell', { name: 'Sam', exact: true })).toBeVisible();
  // The default section (no hash) is Overview and must render too.
  const home = await context.newPage();
  await home.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(home.getByText('Active members')).toBeVisible({ timeout: 20_000 });
});
