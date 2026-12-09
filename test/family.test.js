import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as F from '../src/lib/family.js';

const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
const P2 = '1c0f3d52-6e8b-4a4f-8b32-7d9e3f5a8b21';

function makeCtx() {
  let n = 0;
  return { now: '2026-12-08T10:00:00.000Z', newId: (prefix) => `${prefix}-${(++n).toString(16).padStart(8, '0')}` };
}

function base() {
  const ctx = makeCtx();
  let doc = F.newFamily('Alex', ctx);
  let r = F.addMember(doc, 'Sam', ctx);
  doc = r.doc;
  const sam = r.memberId;
  r = F.addMember(doc, 'Jo', ctx);
  doc = r.doc;
  const jo = r.memberId;
  doc = F.shareProject(doc, { projectId: P1, name: 'Family trip' }, ctx);
  doc = F.shareProject(doc, { projectId: P2, name: "Sam's space" }, ctx);
  doc = F.grantAccess(doc, sam, P1, ctx);
  doc = F.grantAccess(doc, jo, P1, ctx);
  doc = F.grantAccess(doc, sam, P2, ctx);
  return { ctx, doc, sam, jo };
}

test('a new family validates and logs family.created', () => {
  const doc = F.newFamily('Alex', makeCtx());
  assert.deepEqual(F.validateFamily(doc), []);
  assert.equal(doc.schema, 'claude-family/owner');
  assert.equal(doc.family.ownerName, 'Alex');
  assert.equal(doc.family.status, 'active');
  assert.deepEqual(doc.activity.map((e) => e.action), ['family.created']);
});

test('member lifecycle: add → deactivate → reactivate → deactivate → delete; delete before deactivate throws; delete removes their access', () => {
  let { ctx, doc, sam } = base();
  assert.throws(() => F.deleteMember(doc, sam, ctx), /deactivate/i);
  doc = F.setMemberStatus(doc, sam, 'deactivated', ctx);
  assert.equal(doc.members.find((m) => m.id === sam).status, 'deactivated');
  assert.equal(doc.members.find((m) => m.id === sam).deactivatedAt, ctx.now);
  doc = F.setMemberStatus(doc, sam, 'active', ctx);
  assert.equal(doc.members.find((m) => m.id === sam).deactivatedAt, null);
  doc = F.setMemberStatus(doc, sam, 'deactivated', ctx);
  doc = F.deleteMember(doc, sam, ctx);
  assert.equal(doc.members.some((m) => m.id === sam), false);
  assert.equal(doc.projects.some((p) => p.access.some((a) => a.memberId === sam)), false);
  const actions = doc.activity.filter((e) => e.refs.memberId === sam).map((e) => e.action);
  assert.deepEqual(actions.slice(-4), ['member.deactivated', 'member.reactivated', 'member.deactivated', 'member.deleted']);
});

test('project and access lifecycle mirror the member rules; access events carry memberId and projectId', () => {
  let { ctx, doc, jo } = base();
  assert.throws(() => F.deleteProject(doc, P1, ctx), /deactivate/i);
  assert.throws(() => F.deleteAccess(doc, jo, P1, ctx), /deactivate/i);
  doc = F.setAccessStatus(doc, jo, P1, 'deactivated', ctx);
  const ev = doc.activity.at(-1);
  assert.equal(ev.action, 'access.deactivated');
  assert.deepEqual(ev.refs, { memberId: jo, projectId: P1 });
  doc = F.deleteAccess(doc, jo, P1, ctx);
  assert.equal(doc.projects.find((p) => p.projectId === P1).access.some((a) => a.memberId === jo), false);
  doc = F.setProjectStatus(doc, P1, 'deactivated', ctx);
  doc = F.setProjectStatus(doc, P1, 'active', ctx);
  doc = F.setProjectStatus(doc, P1, 'deactivated', ctx);
  doc = F.deleteProject(doc, P1, ctx);
  assert.equal(doc.projects.some((p) => p.projectId === P1), false);
  assert.equal(doc.activity.at(-1).action, 'project.deleted');
  assert.equal(F.shareProject(doc, { projectId: P2, name: 'again' }, ctx), doc, 'sharing twice is a no-op');
});

test('allowedProjectIds needs member, Project and access active and family active', () => {
  const { ctx, doc, sam } = base();
  const cases = [
    [doc, [P1, P2]],
    [F.setMemberStatus(doc, sam, 'deactivated', ctx), []],
    [F.setProjectStatus(doc, P1, 'deactivated', ctx), [P2]],
    [F.setAccessStatus(doc, sam, P2, 'deactivated', ctx), [P1]],
    [F.endFamily(doc, ctx), []],
  ];
  for (const [d, expected] of cases) assert.deepEqual(F.allowedProjectIds(d, sam), expected);
});

test('memberState: unknown id → removed; deactivated → paused; ended family → ended', () => {
  const { ctx, doc, sam } = base();
  assert.equal(F.memberState(doc, sam), 'active');
  assert.equal(F.memberState(doc, 'm-ffffffff'), 'removed');
  assert.equal(F.memberState(F.setMemberStatus(doc, sam, 'deactivated', ctx), sam), 'paused');
  assert.equal(F.memberState(F.endFamily(doc, ctx), sam), 'ended');
});

test('memberProjects lists every shared Project with access, open or not', () => {
  const { ctx, doc, sam } = base();
  const d = F.setAccessStatus(doc, sam, P1, 'deactivated', ctx);
  assert.deepEqual(F.memberProjects(d, sam), [
    { projectId: P1, name: 'Family trip', open: false },
    { projectId: P2, name: "Sam's space", open: true },
  ]);
});

test('ownerTargets joins member names and skips deactivated members and Projects', () => {
  const { ctx, doc, jo } = base();
  assert.deepEqual(F.ownerTargets(doc), [{ projectId: P1, name: 'Sam and Jo' }, { projectId: P2, name: 'Sam' }]);
  assert.deepEqual(F.ownerTargets(F.setMemberStatus(doc, jo, 'deactivated', ctx)), [{ projectId: P1, name: 'Sam' }, { projectId: P2, name: 'Sam' }]);
  assert.deepEqual(F.ownerTargets(F.setProjectStatus(doc, P2, 'deactivated', ctx)), [{ projectId: P1, name: 'Sam and Jo' }]);
  assert.deepEqual(F.ownerTargets(F.endFamily(doc, ctx)), []);
});

test('activityFor filters by memberId, by projectId, and returns all newest first', () => {
  const { doc, jo } = base();
  const all = F.activityFor(doc, {});
  assert.equal(all.length, doc.activity.length);
  assert.equal(all[0].id, doc.activity.at(-1).id);
  assert.ok(F.activityFor(doc, { memberId: jo }).every((e) => e.refs.memberId === jo));
  assert.deepEqual(F.activityFor(doc, { projectId: P2 }).map((e) => e.action), ['access.granted', 'project.shared']);
});

test('activity keeps only the newest 500', () => {
  const ctx = makeCtx();
  let doc = F.newFamily('Alex', ctx);
  for (let i = 0; i < 260; i++) {
    const r = F.addMember(doc, `M${i}`, ctx);
    doc = F.setMemberStatus(r.doc, r.memberId, 'deactivated', ctx);
  }
  assert.equal(doc.activity.length, 500);
  assert.equal(doc.activity.at(-1).action, 'member.deactivated');
  assert.ok(!doc.activity.some((e) => e.action === 'family.created'));
});

test('validateFamily reports a bad member id, a bad status and a wrong schema; every document the mutations produce validates', () => {
  const { ctx, doc, sam } = base();
  assert.deepEqual(F.validateFamily(doc), []);
  const bad = structuredClone(doc);
  bad.members[0].id = 'sam';
  bad.members[1].status = 'gone';
  bad.schema = 'other';
  const errors = F.validateFamily(bad);
  assert.equal(errors.length, 3, errors.join('; '));
  assert.ok(F.validateFamily(null).length > 0);
  let d = F.setAccessStatus(doc, sam, P1, 'deactivated', ctx);
  d = F.setMemberStatus(d, sam, 'deactivated', ctx);
  d = F.deleteMember(d, sam, ctx);
  d = F.endFamily(d, ctx);
  assert.deepEqual(F.validateFamily(d), []);
});

test('mutations never change their input document', () => {
  const { ctx, doc, sam } = base();
  const frozen = JSON.stringify(doc);
  F.addMember(doc, 'Riya', ctx);
  F.setMemberStatus(doc, sam, 'deactivated', ctx);
  F.setAccessStatus(doc, sam, P1, 'deactivated', ctx);
  F.setProjectStatus(doc, P1, 'deactivated', ctx);
  F.endFamily(doc, ctx);
  assert.equal(JSON.stringify(doc), frozen);
});

test('newId makes ids that match the schema patterns', () => {
  assert.match(F.newId('m'), /^m-[0-9a-f]{8}$/);
  assert.match(F.newId('a'), /^a-[0-9a-f]{8}$/);
});

test('validateFamily checks projects, access, activity and family fields', () => {
  const { doc } = base();
  const bad = structuredClone(doc);
  bad.projects[0].projectId = 'not-a-uuid';
  bad.projects[0].access[0].status = 'paused';
  bad.projects[1].access = 'none';
  bad.activity[0].refs = { memberId: 'x', projectId: 'y' };
  bad.activity[1].note = 'n'.repeat(201);
  bad.activity[2].action = 'Bad Action';
  bad.family.status = 'gone';
  bad.updatedAt = 'yesterday';
  const errors = F.validateFamily(bad);
  for (const part of ['projects[0].projectId', 'projects[0].access[0].status', 'projects[1].access', 'activity[0].refs.memberId', 'activity[0].refs.projectId', 'activity[1].note', 'activity[2]', 'family.status', 'updatedAt']) {
    assert.ok(errors.some((e) => e.includes(part)), `${part} not reported: ${errors.join('; ')}`);
  }
  const noLists = { ...structuredClone(doc), members: null, projects: null, activity: null, family: null };
  assert.equal(F.validateFamily(noLists).length, 4);
});

test('setFamilyRules stores the Owner\'s rules (or null for the default) and logs rules.changed', () => {
  const { ctx, doc } = base();
  const custom = F.setFamilyRules(doc, 'Be kind.\n- No connectors.', ctx);
  assert.equal(custom.family.rules, 'Be kind.\n- No connectors.');
  assert.equal(custom.activity.at(-1).action, 'rules.changed');
  assert.deepEqual(F.validateFamily(custom), []);
  assert.equal(F.setFamilyRules(custom, null, ctx).family.rules, null);
  assert.ok(F.validateFamily({ ...custom, family: { ...custom.family, rules: 'x'.repeat(4001) } }).some((e) => e.includes('family.rules')));
  assert.throws(() => F.setFamilyRules(doc, '   ', ctx), /empty/i);
});
