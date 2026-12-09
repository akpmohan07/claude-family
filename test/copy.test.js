import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as copy from '../src/lib/copy.js';

const GENDERED = /\b(she|her|hers|he|him|his)\b/i;

test('pause names the member and never guesses a pronoun', () => {
  const p = copy.pause('Sam');
  assert.equal(p.title, "These are Sam's chats.");
  assert.deepEqual(p.body, ["Sam trusts that this space is theirs.", 'Opening it without asking could break that trust.']);
  assert.equal(p.question, 'Have you asked Sam?');
  assert.equal(p.back, 'Go back');
  assert.equal(p.open, "I've asked Sam — open");
  assert.doesNotMatch(JSON.stringify(p), GENDERED);
});

test('labels, sidebar and notes use the exact spec copy', () => {
  assert.equal(copy.projectLabel('Jo'), "Jo's space");
  assert.equal(copy.projectTooltip('Jo'), "This is Jo's space. Ask Jo before opening it.");
  assert.deepEqual(copy.sidebar('Sam', 'Alex'), {
    title: "Sam's space",
    privacy: 'This is your space. Alex has agreed not to open it without asking you.',
    newChat: 'New chat',
    chats: 'Chats',
    leave: 'Leave member mode',
  });
  assert.equal(copy.memoryNote('Alex'), 'Only Alex can change this.');
  assert.equal(copy.leaveMemberConfirm('Alex').check, "I've told Alex.");
  assert.match(copy.leaveMemberConfirm('Alex').points[1], /This signs this browser out of Claude\. Signing back in needs Alex's sign-in code\./);
  assert.equal(copy.leaveOwnerConfirm(['Sam', 'Jo', 'Riya']).check, "I've told Sam, Jo and Riya.");
  assert.equal(copy.inviteIntro('Alex'), 'Alex invited you to your own space.');
  assert.equal(copy.inviteMessage(), 'Install Claude Family before opening Claude, then paste this code.');
  assert.equal(copy.signInHint('Alex'), 'Alex will type the sign-in code from their email.');
  assert.equal(copy.removeConfirm('Jo').title, 'Remove Jo?');
  assert.equal(copy.startupFailed(), "Claude Family couldn't load. Reload the page.");
  assert.equal(copy.signedOutRetry(), 'Sign in to claude.ai in this browser, then press Retry.');
});

test('agreements and scenes match the spec', () => {
  assert.deepEqual(copy.ownerAgreement(), [
    "I won't open a member's chats without asking them first.",
    "I won't use the phone app, another browser, or turn the extension off to read them.",
    "I'll keep this account's sign-in email to myself.",
  ]);
  assert.deepEqual(copy.memberAgreement(), [
    "I'll keep my chats in my space.",
    "I won't use the phone app or another browser with this account to look at anyone else's chats.",
    'I understand this is a curtain between us, not a lock.',
  ]);
  assert.deepEqual(copy.scenes().map((s) => s.words), [
    'One Claude account, shared by the family.',
    'Curtains give each person their own space.',
    "It's a curtain, not a lock. The Claude phone app, another browser, or turning this extension off shows everything.",
    "Ask before you open anyone else's chats. Don't peek from the phone app.",
    "Respect each other's space.",
  ]);
  assert.equal(copy.memberSlot(1), 'Member 1');
  assert.equal(copy.otherMembers(), 'Other members');
});

test('every copy function returns non-empty strings for Tamil names', () => {
  const m = 'செல்வி', o = 'குமார்';
  const values = [copy.pause(m), copy.projectLabel(m), copy.projectTooltip(m), copy.sidebar(m, o), copy.memoryNote(o),
    copy.leaveMemberConfirm(o), copy.inviteIntro(o), copy.signInHint(o), copy.removeConfirm(m), copy.leaveOwnerConfirm([m]),
    copy.endedNote(o), copy.removedNote(o, m), copy.leftNote(m), copy.memberNotice('ended', o), copy.signedOutNotice(o)];
  for (const v of values) {
    const strings = typeof v === 'string' ? [v] : Object.values(v).flat();
    for (const s of strings) assert.ok(typeof s === 'string' && s.length > 0);
  }
  assert.ok(copy.pause(m).title.includes(m));
});
