import { test } from 'vitest';
import assert from 'node:assert/strict';
import { requestSignOut, runPendingSignOut, signOutFromPage, LOGOUT_URL } from '../src/lib/signout.js';
import { createStore } from '../src/lib/storage.js';
import { wireBackground } from '../src/background.js';
import { fakeChrome } from './helpers/fakes.js';
import { makeDom, tick } from './helpers/dom.js';

const member = { role: 'member', ownerName: 'Alex', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b', agreedAt: 'x' };
const owner = { role: 'owner', ownerName: 'Alex', members: [], browserId: 'b', agreedAt: 'x' };
const logoutDom = () => makeDom('<!doctype html><body><div role="alertdialog"><h2>Log out of Claude?</h2><button>Cancel</button><button>Log out</button></div></body>', 'https://claude.ai/logout');
const api = (signedIn) => ({ isSignedIn: async () => signedIn });

test('content side does nothing on /logout when no sign-out was requested', async () => {
  const f = fakeChrome();
  const store = createStore(f.local);
  const { doc, win } = logoutDom();
  let clicked = false;
  doc.querySelectorAll('button')[1].addEventListener('click', () => (clicked = true));
  assert.equal(await runPendingSignOut({ doc, win, api: api(true), store }), false);
  assert.equal(clicked, false);
});

test('content side clicks Log out when a sign-out was requested', async () => {
  const f = fakeChrome();
  const store = createStore(f.local);
  await store.setSignOutPending(true);
  const { doc, win } = logoutDom();
  let clicked = '';
  for (const b of doc.querySelectorAll('button')) b.addEventListener('click', () => (clicked = b.textContent));
  assert.equal(await runPendingSignOut({ doc, win, api: api(true), store, waitMs: 10 }), true);
  assert.equal(clicked, 'Log out');
  assert.equal(await store.isSignOutPending(), true);
});

test('content side clears the flag only once claude.ai reports signed out', async () => {
  const f = fakeChrome();
  const store = createStore(f.local);
  await store.setSignOutPending(true);
  const { doc, win } = makeDom(undefined, 'https://claude.ai/login?from=logout');
  assert.equal(await runPendingSignOut({ doc, win, api: api(true), store }), false);
  assert.equal(await store.isSignOutPending(), true);
  assert.equal(await runPendingSignOut({ doc, win, api: api(false), store }), true);
  assert.equal(await store.isSignOutPending(), false);
});

test('signOutFromPage keeps the config until the verified sign-out, then clears it', async () => {
  const f = fakeChrome();
  const store = createStore(f.local);
  await store.save(member);
  const assigned = [];
  signOutFromPage({ store, win: { location: { assign: (u) => assigned.push(u) } } });
  await tick(5);
  assert.deepEqual(assigned, ['/logout']);
  assert.deepEqual(await store.load(), member);
  const { doc, win } = makeDom(undefined, 'https://claude.ai/login');
  await runPendingSignOut({ doc, win, api: api(false), store });
  assert.equal(await store.load(), null);
});

test('extension side resolves when the sign-out is verified', async () => {
  const f = fakeChrome();
  const store = createStore(f.local);
  const done = requestSignOut(f.chromeApi, store, { timeoutMs: 1000 });
  await tick(5);
  assert.deepEqual(f.calls.created[0], { url: LOGOUT_URL, active: true });
  const { doc, win } = makeDom(undefined, 'https://claude.ai/login');
  await runPendingSignOut({ doc, win, api: api(false), store });
  await done;
});

test('extension side rejects with guidance on timeout', async () => {
  const f = fakeChrome();
  await assert.rejects(requestSignOut(f.chromeApi, createStore(f.local), { timeoutMs: 20 }),
    { message: "Couldn't sign out. Click Log out on the claude.ai tab, then try again." });
});

test('uninstall URL follows the role', async () => {
  const f = fakeChrome();
  wireBackground(f.chromeApi);
  await tick(5);
  const store = createStore(f.local);
  await store.save(member);
  await tick(5);
  assert.equal(f.calls.uninstallUrls.at(-1), LOGOUT_URL);
  await store.save(owner);
  await tick(5);
  assert.equal(f.calls.uninstallUrls.at(-1), '');
  await store.save(member);
  await store.clear();
  await tick(5);
  assert.equal(f.calls.uninstallUrls.at(-1), '');
});

test('re-enable signs out a member, not an owner', async () => {
  for (const [cfg, expected] of [[member, 1], [owner, 0]]) {
    const f = fakeChrome({ stored: cfg, withOnEnabled: true });
    wireBackground(f.chromeApi);
    for (const fn of f.listeners.enabled) fn();
    await tick(10);
    assert.equal(f.calls.created.filter((c) => c.url === LOGOUT_URL).length, expected);
  }
});

test('missing runtime.onEnabled does not throw', () => {
  const f = fakeChrome({ stored: member });
  assert.doesNotThrow(() => wireBackground(f.chromeApi));
});
