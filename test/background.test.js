import { test } from 'vitest';
import assert from 'node:assert/strict';
import { wireBackground } from '../src/background.js';
import { fakeChrome } from './helpers/fakes.js';

test('opens the welcome page on install', async () => {
  const f = fakeChrome();
  wireBackground(f.chromeApi);
  for (const fn of f.listeners.installed) await fn({ reason: 'install' });
  assert.deepEqual(f.calls.created.map((c) => c.url), ['welcome.html']);
});

test('does not open the welcome page on update', async () => {
  const f = fakeChrome();
  wireBackground(f.chromeApi);
  for (const fn of f.listeners.installed) await fn({ reason: 'update' });
  assert.equal(f.calls.created.length, 0);
});

test('an update over leftover POC settings clears them and opens the welcome page', async () => {
  const f = fakeChrome({ stored: { role: 'owner', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b1' } });
  wireBackground(f.chromeApi);
  for (const fn of f.listeners.installed) await fn({ reason: 'update' });
  assert.deepEqual(f.calls.created.map((c) => c.url), ['welcome.html']);
  assert.equal(f.local.data.role, undefined);
  assert.equal(f.local.data.browserId, 'b1');
});

test('opens the settings page when the member account button asks', async () => {
  const f = fakeChrome();
  let opened = 0;
  f.chromeApi.runtime.openOptionsPage = async () => { opened++; };
  wireBackground(f.chromeApi);
  for (const fn of f.listeners.message) fn({ type: 'cf:openSettings' }, {}, () => {});
  assert.equal(opened, 1);
});

test('cf:openSettings with a section opens the console at that section', async () => {
  const f = fakeChrome();
  f.chromeApi.runtime.getURL = (p) => `chrome-extension://id/${p}`;
  wireBackground(f.chromeApi);
  for (const l of f.listeners.message ?? []) l({ type: 'cf:openSettings', section: 'settings' });
  assert.ok(f.calls.created.some((c) => c.url === 'chrome-extension://id/options.html#settings'));
});
