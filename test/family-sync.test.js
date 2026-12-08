import { test } from 'vitest';
import assert from 'node:assert/strict';
import { syncFamily, viewKey, watchFamily, watchStoredFamily } from '../src/lib/family-sync.js';
import { createStore } from '../src/lib/storage.js';
import { newFamily, addMember, shareProject, grantAccess, setAccessStatus, setMemberStatus } from '../src/lib/family.js';
import { FAMILY_FILE } from '../src/lib/family-store.js';
import { fakeArea } from './helpers/fakes.js';
import { createGate } from '../src/lib/gate.js';
import { tick } from './helpers/dom.js';

const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
let n = 0;
const ctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-${(++n).toString(16).padStart(8, '0')}` };
let doc = newFamily('Alex', ctx);
const r = addMember(doc, 'Sam', ctx);
doc = grantAccess(shareProject(r.doc, { projectId: P1, name: 'Trip' }, ctx), r.memberId, P1, ctx);
const sam = r.memberId;
const memberCfg = { role: 'member', memberId: sam };
const ownerCfg = { role: 'owner' };

const apiWith = (content) => ({ listDocs: async () => (content instanceof Error ? Promise.reject(content) : [{ uuid: 'd', file_name: FAMILY_FILE, content: JSON.stringify(content), created_at: '2026-12-08T10:00:00Z' }]) });

test('syncFamily caches a valid read and falls back to the cache on error', async () => {
  const store = createStore(fakeArea());
  assert.deepEqual(await syncFamily({ api: apiWith(doc), orgId: 'o', store, familyId: 'f' }), doc);
  assert.deepEqual(await store.getFamily(), doc);
  assert.deepEqual(await syncFamily({ api: apiWith(new Error('offline')), orgId: 'o', store, familyId: 'f' }), doc);
});

test('viewKey changes when access is deactivated and not when only activity grows', () => {
  const paused = setAccessStatus(doc, sam, P1, 'deactivated', ctx);
  assert.notEqual(viewKey(paused, memberCfg), viewKey(doc, memberCfg));
  assert.notEqual(viewKey(paused, ownerCfg), viewKey(doc, ownerCfg));
  const busier = { ...doc, activity: [...doc.activity, { ...doc.activity[0], id: 'a-ffffffff' }] };
  assert.equal(viewKey(busier, memberCfg), viewKey(doc, memberCfg));
  assert.notEqual(viewKey(setMemberStatus(doc, sam, 'deactivated', ctx), memberCfg), viewKey(doc, memberCfg));
  assert.equal(viewKey(null, memberCfg), 'none');
});

// A window whose visibility and clock the test controls.
function fakeWin() {
  const listeners = { visibilitychange: [], focus: [] };
  let now = 0;
  const win = {
    document: { visibilityState: 'visible', addEventListener: (t, f) => listeners[t].push(f), removeEventListener: (t, f) => { listeners[t] = listeners[t].filter((x) => x !== f); } },
    addEventListener: (t, f) => listeners[t].push(f),
    removeEventListener: (t, f) => { listeners[t] = listeners[t].filter((x) => x !== f); },
    setTimeout: (f) => setTimeout(f, 0),
  };
  return {
    win,
    clock: () => now,
    advance: (ms) => { now += ms; },
    fire: async (type) => { for (const f of [...listeners[type]]) f(); await tick(5); },
    hide: () => { win.document.visibilityState = 'hidden'; },
    show: () => { win.document.visibilityState = 'visible'; },
  };
}

test('watchFamily checks on load, when the tab comes back into view and on window focus — at most once every 5 minutes', async () => {
  const w = fakeWin();
  let calls = 0;
  const stop = watchFamily({ initial: doc, win: w.win, gate: createGate(fakeArea(), 'family', { now: w.clock }), sync: async () => (calls++, doc), key: (d) => viewKey(d, memberCfg), onChange() {} });
  await tick(5);
  assert.equal(calls, 1, 'on load');
  await w.fire('focus');
  assert.equal(calls, 1, 'a burst of switches within 5 minutes reads once');
  w.advance(300_000);
  w.hide();
  await w.fire('visibilitychange');
  assert.equal(calls, 1, 'not when the tab is hidden');
  w.show();
  await w.fire('visibilitychange');
  assert.equal(calls, 2, 'back into view');
  w.advance(300_000);
  await w.fire('focus');
  assert.equal(calls, 3, 'window focus');
  stop();
  w.advance(300_000);
  await w.fire('focus');
  assert.equal(calls, 3, 'stop ends it');
});

test('watchFamily calls onChange once when the view key changes, and keeps going after a failed sync', async () => {
  const w = fakeWin();
  const results = [new Error('offline'), doc, setAccessStatus(doc, sam, P1, 'deactivated', ctx)];
  let changes = 0;
  watchFamily({ initial: doc, win: w.win, gate: createGate(fakeArea(), 'family', { now: w.clock }), sync: async () => { const r = results.shift(); if (r instanceof Error) throw r; return r; }, key: (d) => viewKey(d, memberCfg), onChange: () => changes++ });
  await tick(5);
  for (let i = 0; i < 3; i++) {
    w.advance(300_000);
    await w.fire('focus');
  }
  assert.equal(changes, 1);
});

test('watchStoredFamily reloads the Owner\'s tabs when this browser\'s copy changes what they show', () => {
  const listeners = [];
  const area = { onChanged: { addListener: (f) => listeners.push(f) } };
  let changes = 0;
  watchStoredFamily({ storage: area, initial: doc, key: (d) => viewKey(d, ownerCfg), onChange: () => changes++ });
  listeners[0]({ family: { newValue: { ...doc, activity: [] } } });
  assert.equal(changes, 0, 'activity alone changes nothing');
  listeners[0]({ family: { newValue: setAccessStatus(doc, sam, P1, 'deactivated', ctx) } });
  listeners[0]({ role: { newValue: 'owner' } });
  assert.equal(changes, 1);
});

test('a family Project that moved is found by name and the new familyId is saved', async () => {
  const store = createStore(fakeArea());
  await store.save({ role: 'member', ownerName: 'Alex', memberName: 'Sam', familyId: 'old', memberId: sam, browserId: 'b', agreedAt: 't' });
  const api = {
    listProjects: async () => [{ uuid: 'fam2', name: 'Claude Family' }],
    listDocs: async (_o, pid) => {
      if (pid === 'old') throw Object.assign(new Error('404'), { status: 404 });
      return [{ uuid: 'd', file_name: FAMILY_FILE, content: JSON.stringify(doc), created_at: '2026-12-08T10:00:00Z' }];
    },
  };
  assert.deepEqual(await syncFamily({ api, orgId: 'o', store, familyId: 'old' }), doc);
  assert.equal((await store.load()).familyId, 'fam2');
});

test('a 404 with no other family Project keeps the cached copy', async () => {
  const store = createStore(fakeArea());
  await store.setFamily(doc);
  const api = { listProjects: async () => { throw new Error('offline'); }, listDocs: async () => { throw Object.assign(new Error('404'), { status: 404 }); } };
  assert.deepEqual(await syncFamily({ api, orgId: 'o', store, familyId: 'old' }), doc);
});

test('watchFamily without a gate checks on every trigger', async () => {
  const w = fakeWin();
  let calls = 0;
  const stop = watchFamily({ initial: doc, win: w.win, sync: async () => (calls++, doc), key: (d) => viewKey(d, memberCfg), onChange() {} });
  await tick(5);
  await w.fire('focus');
  stop();
  assert.equal(calls, 2);
});
