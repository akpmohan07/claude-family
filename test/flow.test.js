import { test } from 'vitest';
import assert from 'node:assert/strict';
import { initialState, next } from '../src/lib/flow.js';

const run = (events, s = initialState()) => events.reduce(next, s);
const kiru = { member: { name: 'Sam', projectId: 'p1' }, inviteCode: 'CODE1' };

test('full owner path', () => {
  const s = run([
    { type: 'chooseOwner' },
    { type: 'acceptRisks' },
    { type: 'setName', name: ' Alex ' },
    { type: 'agree', at: '2026-12-08T00:00:00Z' },
    { type: 'memberAdded', ...kiru },
    { type: 'finish' },
  ]);
  assert.deepEqual(s, {
    step: 'done', role: 'owner', ownerName: 'Alex', agreedAt: '2026-12-08T00:00:00Z',
    members: [{ name: 'Sam', projectId: 'p1', inviteCode: 'CODE1' }],
  });
});

test('full member path', () => {
  const invite = { ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' };
  const steps = [];
  let s = initialState();
  for (const e of [{ type: 'chooseMember' }, { type: 'inviteOk', invite }, { type: 'agree', at: 't' }, { type: 'signedOut' }, { type: 'openedSignIn' }]) {
    s = next(s, e);
    steps.push(s.step);
  }
  assert.deepEqual(steps, ['invite', 'explain', 'signingOut', 'signIn', 'done']);
  assert.deepEqual(s.invite, invite);
  assert.equal(s.agreedAt, 't');
});

test('finish is refused with zero members', () => {
  const s = run([{ type: 'chooseOwner' }, { type: 'acceptRisks' }, { type: 'setName', name: 'Alex' }, { type: 'agree', at: 't' }, { type: 'finish' }]);
  assert.equal(s.step, 'members');
});

test('an empty owner name is refused', () => {
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'acceptRisks' }, { type: 'setName', name: '  ' }]).step, 'ownerName');
});

test('back goes to the previous step, but not out of sign-out or sign-in', () => {
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'back' }]).step, 'role');
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'acceptRisks' }, { type: 'setName', name: 'M' }, { type: 'back' }]).step, 'ownerName');
  assert.equal(run([{ type: 'chooseMember' }, { type: 'inviteOk', invite: {} }, { type: 'back' }]).step, 'invite');
  assert.equal(run([{ type: 'chooseMember' }, { type: 'inviteOk', invite: {} }, { type: 'agree', at: 't' }, { type: 'back' }]).step, 'signingOut');
  assert.equal(run([{ type: 'chooseMember' }, { type: 'inviteOk', invite: {} }, { type: 'agree', at: 't' }, { type: 'signedOut' }, { type: 'back' }]).step, 'signIn');
});

test('invalid events leave the state unchanged', () => {
  const s = run([{ type: 'chooseOwner' }]);
  assert.equal(next(s, { type: 'signedOut' }), s);
  assert.equal(next(s, { type: 'nonsense' }), s);
});

test('resume from JSON behaves the same and keeps added members with their codes', () => {
  const mid = run([{ type: 'chooseOwner' }, { type: 'acceptRisks' }, { type: 'setName', name: 'Alex' }, { type: 'agree', at: 't' }, { type: 'memberAdded', ...kiru }]);
  const restored = JSON.parse(JSON.stringify(mid));
  assert.equal(restored.members[0].inviteCode, 'CODE1');
  const s = next(next(restored, { type: 'memberAdded', member: { name: 'Jo', projectId: 'p2' }, inviteCode: 'CODE2' }), { type: 'finish' });
  assert.equal(s.step, 'done');
  assert.deepEqual(s.members.map((m) => m.inviteCode), ['CODE1', 'CODE2']);
});

test('owner flow creates the family once even if the members step is re-entered', async () => {
  const { needsFamily } = await import('../src/lib/flow.js');
  let s = next(next(next(next(initialState(), { type: 'chooseOwner' }), { type: 'acceptRisks' }), { type: 'setName', name: 'Alex' }), { type: 'agree', at: 't' });
  assert.equal(s.step, 'members');
  assert.equal(needsFamily(s), true);
  s = next(s, { type: 'familyCreated', familyId: 'fam1' });
  assert.equal(s.familyId, 'fam1');
  assert.equal(needsFamily(s), false);
  s = next(next(s, { type: 'back' }), { type: 'agree', at: 't2' });
  assert.equal(s.step, 'members');
  assert.equal(needsFamily(s), false);
});

test('member flow keeps familyId and memberId from a v2 code', async () => {
  const { memberConfigFrom } = await import('../src/lib/flow.js');
  const v2 = { v: 2, familyId: 'fam1', memberId: 'm-00000001', ownerName: 'Alex', memberName: 'Sam' };
  assert.deepEqual(memberConfigFrom(v2, { browserId: 'b', at: 't' }), { role: 'member', ownerName: 'Alex', memberName: 'Sam', familyId: 'fam1', memberId: 'm-00000001', browserId: 'b', agreedAt: 't' });
  const v1 = { v: 1, ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' };
  assert.deepEqual(memberConfigFrom(v1, { browserId: 'b', at: 't' }), { role: 'member', ownerName: 'Alex', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b', agreedAt: 't' });
});

test('familyCreated is kept even if the Owner went back meanwhile', () => {
  let s = next(next(next(next(initialState(), { type: 'chooseOwner' }), { type: 'acceptRisks' }), { type: 'setName', name: 'Alex' }), { type: 'agree', at: 't' });
  s = next(s, { type: 'back' });
  s = next(s, { type: 'familyCreated', familyId: 'fam1' });
  assert.equal(s.step, 'explain');
  assert.equal(s.familyId, 'fam1');
});

test('an Owner name over 40 characters is refused', () => {
  const s = next(next(next(initialState(), { type: 'chooseOwner' }), { type: 'acceptRisks' }), { type: 'setName', name: 'x'.repeat(41) });
  assert.equal(s.step, 'ownerName');
});

test('the Owner sees the risks screen first: role → risks → name; Back from name returns to risks, from risks to role', () => {
  let s = next(initialState(), { type: 'chooseOwner' });
  assert.equal(s.step, 'risks');
  assert.equal(next(s, { type: 'back' }).step, 'role');
  s = next(s, { type: 'acceptRisks' });
  assert.equal(s.step, 'ownerName');
  assert.equal(next(s, { type: 'back' }).step, 'risks');
});
