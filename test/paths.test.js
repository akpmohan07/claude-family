import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parsePath, isAuthPath, ownerDecision, memberDecision } from '../src/lib/paths.js';

const members = [{ name: 'Sam', projectId: 'p1' }, { name: 'Jo', projectId: 'p2' }];
const chats = { m1: members[0], m2: members[1], o1: null };
const memberOfChat = (id) => chats[id];
const O = (extra = {}) => ({ members, memberOfChat, allowedOnce: new Set(), ...extra });

test('parsePath', () => {
  assert.deepEqual(parsePath('/chat/c1'), { kind: 'chat', id: 'c1' });
  assert.deepEqual(parsePath('/chat/c1/'), { kind: 'chat', id: 'c1' });
  assert.deepEqual(parsePath('/project/p1/settings'), { kind: 'project', id: 'p1' });
  assert.deepEqual(parsePath('/new'), { kind: 'other' });
  assert.deepEqual(parsePath('/'), { kind: 'other' });
});

test('isAuthPath', () => {
  for (const p of ['/login', '/logout', '/magic-link', '/magic-link/abc', '/verify', '/signup', '/oauth/callback']) assert.equal(isAuthPath(p), true, p);
  for (const p of ['/', '/new', '/project/p1', '/chat/c1', '/loginx']) assert.equal(isAuthPath(p), false, p);
});

test('ownerDecision pauses on any member project and names the member', () => {
  assert.deepEqual(ownerDecision('/project/p2', O()), { action: 'pause', member: members[1] });
  assert.deepEqual(ownerDecision('/project/p1', O()), { action: 'pause', member: members[0] });
});

test('ownerDecision: member chat pauses, unknown checks, owner chat and others allow', () => {
  assert.deepEqual(ownerDecision('/chat/m2', O()), { action: 'pause', member: members[1] });
  assert.deepEqual(ownerDecision('/chat/unknown', O()), { action: 'check' });
  assert.deepEqual(ownerDecision('/chat/o1', O()), { action: 'allow' });
  assert.deepEqual(ownerDecision('/project/p9', O()), { action: 'allow' });
  assert.deepEqual(ownerDecision('/projects', O()), { action: 'allow' });
});

test('ownerDecision allows what the owner opened after the pause', () => {
  assert.deepEqual(ownerDecision('/chat/m1', O({ allowedOnce: new Set(['m1']) })), { action: 'allow' });
  assert.deepEqual(ownerDecision('/project/p1', O({ allowedOnce: new Set(['p1']) })), { action: 'allow' });
});

const M = { projectIds: ['p1'], hasChat: (id) => id === 'm1' };
test('memberDecision allows only own project and own chats', () => {
  assert.equal(memberDecision('/project/p1', M), 'allow');
  assert.equal(memberDecision('/chat/m1', M), 'allow');
  assert.equal(memberDecision('/chat/unknown', M), 'check');
  for (const p of ['/', '/new', '/project/p2', '/settings', '/recents']) assert.equal(memberDecision(p, M), 'redirect', p);
  assert.equal(memberDecision('/projects', M), 'allow', 'the Projects list shows only their own');
});

test('memberDecision allows auth pages while signed out', () => {
  for (const p of ['/login', '/login?from=logout', '/logout', '/magic-link#abc', '/verify'])
    assert.equal(memberDecision(p.split(/[?#]/)[0], { projectIds: ['p1'], hasChat: () => false }), 'allow', p);
});

test('memberDecision allows any of several Projects', () => {
  const two = { projectIds: ['p1', 'p2'], hasChat: () => false };
  assert.equal(memberDecision('/project/p2', two), 'allow');
  assert.equal(memberDecision('/project/p9', two), 'redirect');
});
