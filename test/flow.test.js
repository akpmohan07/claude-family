import { test } from 'vitest';
import assert from 'node:assert/strict';
import { initialState, next } from '../src/lib/flow.js';

const run = (events, s = initialState()) => events.reduce(next, s);
const kiru = { member: { name: 'Sam', projectId: 'p1' }, inviteCode: 'CODE1' };

test('full owner path', () => {
  const s = run([
    { type: 'chooseOwner' },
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
  const s = run([{ type: 'chooseOwner' }, { type: 'setName', name: 'Alex' }, { type: 'agree', at: 't' }, { type: 'finish' }]);
  assert.equal(s.step, 'members');
});

test('an empty owner name is refused', () => {
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'setName', name: '  ' }]).step, 'ownerName');
});

test('back goes to the previous step, but not out of sign-out or sign-in', () => {
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'back' }]).step, 'role');
  assert.equal(run([{ type: 'chooseOwner' }, { type: 'setName', name: 'M' }, { type: 'back' }]).step, 'ownerName');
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
  const mid = run([{ type: 'chooseOwner' }, { type: 'setName', name: 'Alex' }, { type: 'agree', at: 't' }, { type: 'memberAdded', ...kiru }]);
  const restored = JSON.parse(JSON.stringify(mid));
  assert.equal(restored.members[0].inviteCode, 'CODE1');
  const s = next(next(restored, { type: 'memberAdded', member: { name: 'Jo', projectId: 'p2' }, inviteCode: 'CODE2' }), { type: 'finish' });
  assert.equal(s.step, 'done');
  assert.deepEqual(s.members.map((m) => m.inviteCode), ['CODE1', 'CODE2']);
});
