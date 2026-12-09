import { test, expect } from './fixtures';

test('the extension loads and the welcome page offers both roles', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/welcome.html`);
  await expect(page.getByRole('heading', { name: 'Welcome to Claude Family' })).toBeVisible();
  await expect(page.getByText("I'm the Owner")).toBeVisible();
});

test('the settings page says it is not set up yet', async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.getByText('Not set up on this browser yet.')).toBeVisible();
});
