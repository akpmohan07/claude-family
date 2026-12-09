import { test } from 'vitest';
import assert from 'node:assert/strict';
import { encodeInvite, encodeLegacyInvite, decodeInvite, InviteError } from '../src/lib/invite.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');

test('invite v2 round-trips Tamil names', () => {
  const inv = { familyId: 'fam1', memberId: 'm-00000001', ownerName: 'குமார்', memberName: 'செல்வி' };
  const code = encodeInvite(inv);
  assert.equal(code, b64({ v: 2, ...inv }));
  assert.deepEqual(decodeInvite(code), { v: 2, ...inv });
});

test('invite v1 still decodes', () => {
  const v1 = { ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' };
  assert.deepEqual(decodeInvite(b64({ v: 1, ...v1 })), { v: 1, ...v1 });
});

test('decodes a code with line breaks and spaces', () => {
  const code = encodeInvite({ familyId: 'fam1', memberId: 'm-00000001', ownerName: 'Alex', memberName: 'Sam' });
  const mangled = ' ' + code.slice(0, 10) + '\n' + code.slice(10, 20) + ' ' + code.slice(20) + '\n';
  assert.equal(decodeInvite(mangled).memberName, 'Sam');
});

test('rejects garbage, v:3 and missing fields with InviteError', () => {
  for (const bad of ['hello', '', b64({ v: 1, ownerName: 'a', memberName: 'b' }), b64({ v: 1, ownerName: '', memberName: 'b', projectId: 'p' }), b64({ v: 2, ownerName: 'a', memberName: 'b', familyId: 'f' })]) {
    assert.throws(() => decodeInvite(bad), (e) => e instanceof InviteError && e.message === "This isn't a Claude Family invite code.");
  }
  assert.throws(() => decodeInvite(b64({ v: 3, ownerName: 'a', memberName: 'b', projectId: 'p' })),
    (e) => e instanceof InviteError && e.message === 'This invite needs a newer version of Claude Family.');
});

test('encodeLegacyInvite makes a v1 code', () => {
  assert.deepEqual(decodeInvite(encodeLegacyInvite({ ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' })), { v: 1, ownerName: 'Alex', memberName: 'Sam', projectId: 'p1' });
});
