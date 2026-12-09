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
  assert.equal(copy.inviteMessage(), 'Install Family Spaces before opening Claude, then paste this code.');
  assert.equal(copy.signInHint('Alex'), 'Alex will type the sign-in code from their email.');
  assert.equal(copy.memberDeleteConfirm('Jo').title, 'Delete Jo?');
  assert.equal(copy.startupFailed(), "Family Spaces couldn't load. Reload the page.");
  assert.equal(copy.signedOutRetry(), 'Sign in to claude.ai in this browser, then press Retry.');
});

test('agreements and scenes match the spec', () => {
  assert.deepEqual(copy.ownerAgreement().slice(0, 3), [
    "I won't open a member's chats without asking them first.",
    "I won't use the phone app, another browser, or turn the extension off to read them.",
    "I'll keep this account's sign-in email to myself.",
  ]);
  assert.equal(copy.ownerAgreement()[3].href, 'https://www.anthropic.com/legal/consumer-terms');
  assert.match(copy.termsNotice().text, /may not allow sharing/);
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
    copy.leaveMemberConfirm(o), copy.inviteIntro(o), copy.signInHint(o), copy.memberDeleteConfirm(m), copy.leaveOwnerConfirm([m]),
    copy.memberDeactivateConfirm(m), copy.accessDeactivateConfirm(m, m), copy.pausedNotice(), copy.endedNotice(), copy.signedOutNotice(o)];
  for (const v of values) {
    const strings = typeof v === 'string' ? [v] : Object.values(v).flat();
    for (const s of strings) assert.ok(typeof s === 'string' && s.length > 0);
  }
  assert.ok(copy.pause(m).title.includes(m));
});

test('console confirms name the action and what the Owner must have done', () => {
  const all = [copy.memberDeactivateConfirm('Sam'), copy.memberDeleteConfirm('Sam'), copy.projectDeactivateConfirm('Trip'), copy.projectDeleteConfirm('Trip'), copy.accessDeactivateConfirm('Sam', 'Trip'), copy.accessDeleteConfirm('Sam', 'Trip')];
  assert.deepEqual(all.map((c) => c.action), ['Deactivate', 'Delete', 'Deactivate', 'Delete', 'Deactivate', 'Delete']);
  for (const c of all) assert.ok(c.title && c.points.length && c.check);
  assert.equal(copy.familyMissing().restore, 'Restore from this browser');
});

test('ownerEventText words every action, falling back to the event note for deleted things', () => {
  const names = { member: (id) => ({ 'm-1': 'Sam' })[id], project: (id) => ({ p1: 'Trip' })[id] };
  const ev = (action, refs = {}, note) => ({ action, refs, note });
  const cases = [
    [ev('family.created'), 'Family created'], [ev('family.ended'), 'Family ended'],
    [ev('member.added', { memberId: 'm-1' }), 'Sam added'], [ev('member.deactivated', { memberId: 'm-1' }), 'Sam deactivated'],
    [ev('member.reactivated', { memberId: 'm-1' }), 'Sam reactivated'], [ev('member.deleted', { memberId: 'm-9' }, 'Jo'), 'Jo deleted'],
    [ev('project.shared', { projectId: 'p1' }), 'Trip shared'], [ev('project.deactivated', { projectId: 'p1' }), 'Trip deactivated'],
    [ev('project.reactivated', { projectId: 'p1' }), 'Trip reactivated'], [ev('project.deleted', { projectId: 'p9' }, 'Old'), 'Old removed from Family Spaces'],
    [ev('access.granted', { memberId: 'm-1', projectId: 'p1' }), 'Sam can open Trip'], [ev('access.deactivated', { memberId: 'm-1', projectId: 'p1' }), "Sam's access to Trip paused"],
    [ev('access.reactivated', { memberId: 'm-1', projectId: 'p1' }), "Sam's access to Trip resumed"], [ev('access.deleted', { memberId: 'm-9', projectId: 'p9' }), "A member's access to a Project removed"],
    [ev('space.opened'), 'space.opened'],
  ];
  for (const [e, text] of cases) assert.equal(copy.ownerEventText(e, names), text);
});

test('memberEventText words a Member\'s events and falls back to the Owner wording', () => {
  const names = { project: (id) => ({ p1: 'Trip' })[id] };
  const ev = (action, refs = {}, note) => ({ action, refs, note });
  const cases = [
    [ev('member.added', { memberId: 'm-1' }), 'You joined the family'],
    [ev('member.deactivated', { memberId: 'm-1' }), 'The Owner paused your access'],
    [ev('member.reactivated', { memberId: 'm-1' }), 'The Owner restored your access'],
    [ev('access.granted', { memberId: 'm-1', projectId: 'p1' }), 'You were given Trip'],
    [ev('access.deactivated', { memberId: 'm-1', projectId: 'p1' }), 'The Owner paused your access to Trip'],
    [ev('access.reactivated', { memberId: 'm-1', projectId: 'p1' }), 'The Owner restored your access to Trip'],
    [ev('access.deleted', { memberId: 'm-1', projectId: 'p9' }, 'Old'), 'You no longer have Old'],
    [ev('member.deleted', { memberId: 'm-1' }), 'You deleted'],
  ];
  for (const [e, text] of cases) assert.equal(copy.memberEventText(e, names), text);
});

test('leaving with no members, and the offline notice in both cases', () => {
  assert.deepEqual(copy.leaveOwnerConfirm([]).points, ['Family Spaces stops on this browser.']);
  assert.equal(copy.leaveOwnerConfirm([]).check, 'I understand.');
  assert.match(copy.offlineNotice(true), /sign in to claude\.ai/);
  assert.match(copy.offlineNotice(false), /couldn't be reached/);
});

test('family-exists hint, and member wording falls back when a Project name is unknown', () => {
  assert.match(copy.familyExistsHint(), /settings page/);
  assert.equal(copy.memberEventText({ action: 'access.granted', refs: { projectId: 'gone' } }, { project: () => undefined }), 'You were given a Project');
});
