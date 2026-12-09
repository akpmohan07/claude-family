import { test } from 'vitest';
import assert from 'node:assert/strict';
import { encodeInvite, decodeInvite, InviteError } from '../src/lib/invite.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');

test('round-trips Tamil names', () => {
  const inv = { ownerName: 'குமார்', memberName: 'செல்வி', projectId: 'p1' };
  const code = encodeInvite(inv);
  assert.equal(code, b64({ v: 1, ...inv }));
  assert.deepEqual(decodeInvite(code), inv);
});

test('decodes a code with line breaks and spaces', () => {
  const code = encodeInvite({ ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' });
  const mangled = ' ' + code.slice(0, 10) + '\n' + code.slice(10, 20) + ' ' + code.slice(20) + '\n';
  assert.equal(decodeInvite(mangled).memberName, 'Sam');
});

test('rejects garbage, v:2 and missing fields with InviteError', () => {
  for (const bad of ['hello', '', b64({ v: 1, ownerName: 'a', memberName: 'b' }), b64({ v: 1, ownerName: '', memberName: 'b', projectId: 'p' })]) {
    assert.throws(() => decodeInvite(bad), (e) => e instanceof InviteError && e.message === "This isn't a Claude Family invite code.");
  }
  assert.throws(() => decodeInvite(b64({ v: 2, ownerName: 'a', memberName: 'b', projectId: 'p' })),
    (e) => e instanceof InviteError && e.message === 'This invite needs a newer version of Claude Family.');
});
