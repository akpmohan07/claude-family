import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createStore } from '../src/lib/storage.js';
import { fakeArea } from './helpers/fakes.js';

const owner = { role: 'owner', ownerName: 'Alex', members: [], browserId: 'b1', agreedAt: '2026-12-08T00:00:00Z' };
const member = { role: 'member', ownerName: 'Alex', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b2', agreedAt: '2026-12-08T00:00:00Z' };

test('load returns null on a fresh browser', async () => {
  assert.equal(await createStore(fakeArea()).load(), null);
});

test('save then load round-trips owner and member configs', async () => {
  for (const cfg of [owner, member]) {
    const s = createStore(fakeArea());
    await s.save(cfg);
    assert.deepEqual(await s.load(), cfg);
  }
});

test('save replaces the other role\'s keys', async () => {
  const s = createStore(fakeArea());
  await s.save(member);
  await s.save(owner);
  assert.deepEqual(await s.load(), owner);
});

test('clear keeps browserId', async () => {
  const s = createStore(fakeArea());
  const id = await s.getBrowserId();
  await s.save({ ...member, browserId: id });
  await s.clear();
  assert.equal(await s.load(), null);
  assert.equal(await s.getBrowserId(), id);
});

test('getBrowserId is stable across calls', async () => {
  const s = createStore(fakeArea());
  const a = await s.getBrowserId();
  assert.match(a, /^[0-9a-f-]{36}$/);
  assert.equal(await s.getBrowserId(), a);
});

test('addMember appends and removeMember removes by projectId', async () => {
  const s = createStore(fakeArea());
  await s.save(owner);
  await s.addMember({ name: 'Sam', projectId: 'p1' });
  const after = await s.addMember({ name: 'Jo', projectId: 'p2' });
  assert.deepEqual(after.members.map((m) => m.name), ['Sam', 'Jo']);
  const removed = await s.removeMember('p1');
  assert.deepEqual(removed.members, [{ name: 'Jo', projectId: 'p2' }]);
  assert.deepEqual((await s.load()).members, [{ name: 'Jo', projectId: 'p2' }]);
});

test('onboarding flow state round-trips and clears', async () => {
  const s = createStore(fakeArea());
  assert.equal(await s.getFlow(), null);
  await s.setFlow({ step: 'members', members: [] });
  assert.deepEqual(await s.getFlow(), { step: 'members', members: [] });
  await s.setFlow(null);
  assert.equal(await s.getFlow(), null);
});

test('sign-out pending flag round-trips', async () => {
  const s = createStore(fakeArea());
  assert.equal(await s.isSignOutPending(), false);
  await s.setSignOutPending(true);
  assert.equal(await s.isSignOutPending(), true);
  await s.setSignOutPending(false);
  assert.equal(await s.isSignOutPending(), false);
});

test('never stores cookies or session keys', async () => {
  const area = fakeArea();
  const s = createStore(area);
  await s.save(owner);
  await s.addMember({ name: 'Sam', projectId: 'p1' });
  assert.doesNotMatch(JSON.stringify(area.data), /cookie|session/i);
});

test('leftover POC settings are not a valid config', async () => {
  const s = createStore(fakeArea({ role: 'owner', memberName: 'Sam', memberProjectId: 'p1' }));
  assert.equal(await s.load(), null);
  const m = createStore(fakeArea({ role: 'member', memberName: 'Sam', memberProjectId: 'p1' }));
  assert.equal(await m.load(), null); // POC member had no ownerName
});

const ownerV2 = { role: 'owner', ownerName: 'Alex', familyId: 'fam1', browserId: 'b1', agreedAt: '2026-12-08T00:00:00Z' };
const memberV2 = { role: 'member', ownerName: 'Alex', memberName: 'Sam', familyId: 'fam1', memberId: 'm-00000001', browserId: 'b2', agreedAt: '2026-12-08T00:00:00Z' };

test('owner v2 and member v2 configs round-trip', async () => {
  for (const cfg of [ownerV2, memberV2]) {
    const s = createStore(fakeArea());
    await s.save(cfg);
    assert.deepEqual(await s.load(), cfg);
  }
});

test('legacy owner (members, no familyId) and legacy member (memberProjectId) still load', async () => {
  const s = createStore(fakeArea());
  await s.save({ ...owner, members: [{ name: 'Sam', projectId: 'p1' }] });
  assert.deepEqual((await s.load()).members, [{ name: 'Sam', projectId: 'p1' }]);
  assert.equal((await s.load()).familyId, undefined);
  await s.save(member);
  assert.equal((await s.load()).memberProjectId, 'p1');
});

test('a member config needs either familyId and memberId or a legacy Project', async () => {
  const s = createStore(fakeArea());
  await s.save({ ...memberV2, memberId: undefined });
  assert.equal(await s.load(), null);
});

test('setConfig merges into the saved config', async () => {
  const s = createStore(fakeArea());
  await s.save(member);
  await s.setConfig({ familyId: 'fam1', memberId: 'm-00000001' });
  const c = await s.load();
  assert.equal(c.familyId, 'fam1');
  assert.equal(c.memberId, 'm-00000001');
  assert.equal(c.memberProjectId, 'p1');
});

test('family cache round-trips and clear removes it', async () => {
  const s = createStore(fakeArea());
  assert.equal(await s.getFamily(), null);
  await s.setFamily({ schema: 'claude-family/owner' });
  assert.deepEqual(await s.getFamily(), { schema: 'claude-family/owner' });
  await s.clear();
  assert.equal(await s.getFamily(), null);
});

test('saved chat lists round-trip per Project and clear removes them', async () => {
  const s = createStore(fakeArea());
  assert.equal(await s.getChatIds('p1'), null);
  await s.setChatIds('p1', ['c1']);
  await s.setChatIds('p2', ['c2']);
  assert.deepEqual(await s.getChatIds('p1'), ['c1']);
  await s.clear();
  assert.equal(await s.getChatIds('p2'), null);
});
