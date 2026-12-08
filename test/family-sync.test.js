import { test } from 'vitest';
import assert from 'node:assert/strict';
import { syncFamily, viewKey, watchFamily } from '../src/lib/family-sync.js';
import { createStore } from '../src/lib/storage.js';
import { newFamily, addMember, shareProject, grantAccess, setAccessStatus, setMemberStatus } from '../src/lib/family.js';
import { FAMILY_FILE } from '../src/lib/family-store.js';
import { fakeArea } from './helpers/fakes.js';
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

test('watchFamily calls onChange once when the view key changes', async () => {
  const docs = [doc, doc, setAccessStatus(doc, sam, P1, 'deactivated', ctx)];
  let calls = 0;
  let changes = 0;
  const stop = watchFamily({ initial: doc, intervalMs: 5, sync: async () => docs[Math.min(calls++, docs.length - 1)], key: (d) => viewKey(d, memberCfg), onChange: () => changes++ });
  await tick(60);
  stop();
  assert.equal(changes, 1);
});

test('watchFamily keeps checking after a failed sync, and stop ends it', async () => {
  let calls = 0;
  let changes = 0;
  const stop = watchFamily({ initial: doc, intervalMs: 5, sync: async () => { calls++; if (calls === 1) throw new Error('offline'); return calls < 3 ? doc : null; }, key: (d) => viewKey(d, memberCfg), onChange: () => changes++ });
  await tick(40);
  stop();
  assert.equal(changes, 1);
  const after = calls;
  await tick(20);
  assert.equal(calls, after);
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
