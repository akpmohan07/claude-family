// The family document (owner.json; schema in docs/schema/owner.schema.json). Pure functions:
// every mutation returns a new document, appends one activity event and never changes its input.
import { listNames, familyRules } from './copy.js';

export const SCHEMA = 'claude-family/owner';
const MAX_ACTIVITY = 500;
const MEMBER_ID = /^m-[0-9a-f]{6,}$/;
const ACTIVITY_ID = /^a-[0-9a-f]{8,}$/;
const ACTION = /^[a-z]+\.[a-z]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS = ['active', 'deactivated'];

export function newId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `${prefix}-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const clone = (doc) => structuredClone(doc);

function log(doc, ctx, action, refs = {}, note) {
  const event = { id: ctx.newId('a'), at: ctx.now, action, refs };
  if (note) event.note = note.slice(0, 200);
  doc.activity = [...doc.activity, event].slice(-MAX_ACTIVITY);
  doc.updatedAt = ctx.now;
  return doc;
}

const findMember = (doc, id) => doc.members.find((m) => m.id === id);
const findProject = (doc, id) => doc.projects.find((p) => p.projectId === id);
const findAccess = (p, memberId) => p?.access.find((a) => a.memberId === memberId);

function need(thing, what) {
  if (!thing) throw new Error(`${what} not found`);
  return thing;
}

function mustBeDeactivated(thing, what) {
  if (thing.status !== 'deactivated') throw new Error(`Deactivate the ${what} before deleting it`);
}

function setStatus(thing, status, ctx) {
  if (!STATUS.includes(status)) throw new Error(`Unknown status ${status}`);
  thing.status = status;
  thing.deactivatedAt = status === 'deactivated' ? ctx.now : null;
}

const verb = (status) => (status === 'deactivated' ? 'deactivated' : 'reactivated');

export function newFamily(ownerName, ctx) {
  const doc = {
    schema: SCHEMA,
    v: 1,
    family: { ownerName, status: 'active', createdAt: ctx.now, endedAt: null },
    members: [],
    projects: [],
    activity: [],
    updatedAt: ctx.now,
  };
  return log(doc, ctx, 'family.created');
}

export function addMember(doc, name, ctx) {
  const d = clone(doc);
  const memberId = ctx.newId('m');
  d.members.push({ id: memberId, name, status: 'active', addedAt: ctx.now, deactivatedAt: null });
  return { doc: log(d, ctx, 'member.added', { memberId }, name), memberId };
}

export function setMemberStatus(doc, memberId, status, ctx) {
  const d = clone(doc);
  setStatus(need(findMember(d, memberId), 'Member'), status, ctx);
  return log(d, ctx, `member.${verb(status)}`, { memberId });
}

export function deleteMember(doc, memberId, ctx) {
  const d = clone(doc);
  const m = need(findMember(d, memberId), 'Member');
  mustBeDeactivated(m, 'member');
  d.members = d.members.filter((x) => x.id !== memberId);
  for (const p of d.projects) p.access = p.access.filter((a) => a.memberId !== memberId);
  return log(d, ctx, 'member.deleted', { memberId }, m.name);
}

export function shareProject(doc, { projectId, name }, ctx) {
  if (findProject(doc, projectId)) return doc;
  const d = clone(doc);
  d.projects.push({ projectId, name, status: 'active', sharedAt: ctx.now, deactivatedAt: null, access: [] });
  return log(d, ctx, 'project.shared', { projectId }, name);
}

export function setProjectStatus(doc, projectId, status, ctx) {
  const d = clone(doc);
  setStatus(need(findProject(d, projectId), 'Project'), status, ctx);
  return log(d, ctx, `project.${verb(status)}`, { projectId });
}

export function deleteProject(doc, projectId, ctx) {
  const d = clone(doc);
  const p = need(findProject(d, projectId), 'Project');
  mustBeDeactivated(p, 'project');
  d.projects = d.projects.filter((x) => x.projectId !== projectId);
  return log(d, ctx, 'project.deleted', { projectId }, p.name);
}

export function grantAccess(doc, memberId, projectId, ctx) {
  const d = clone(doc);
  need(findMember(d, memberId), 'Member');
  const p = need(findProject(d, projectId), 'Project');
  if (findAccess(p, memberId)) return doc;
  p.access.push({ memberId, status: 'active', grantedAt: ctx.now, deactivatedAt: null });
  return log(d, ctx, 'access.granted', { memberId, projectId });
}

export function setAccessStatus(doc, memberId, projectId, status, ctx) {
  const d = clone(doc);
  setStatus(need(findAccess(findProject(d, projectId), memberId), 'Access'), status, ctx);
  return log(d, ctx, `access.${verb(status)}`, { memberId, projectId });
}

export function deleteAccess(doc, memberId, projectId, ctx) {
  const d = clone(doc);
  const p = need(findProject(d, projectId), 'Project');
  mustBeDeactivated(need(findAccess(p, memberId), 'Access'), 'access');
  p.access = p.access.filter((a) => a.memberId !== memberId);
  return log(d, ctx, 'access.deleted', { memberId, projectId });
}

// The Owner's Project instructions (the text inside <claude-family-instruction>); null = built-in rules.
export function setFamilyRules(doc, text, ctx) {
  if (text !== null && !String(text).trim()) throw new Error("Instructions can't be empty. Use Reset to default instead.");
  const d = clone(doc);
  d.family.rules = text === null ? null : String(text).trim();
  return log(d, ctx, 'rules.changed');
}

export const familyRulesOf = (doc) => doc?.family?.rules ?? familyRules();

export function endFamily(doc, ctx) {
  const d = clone(doc);
  d.family.status = 'ended';
  d.family.endedAt = ctx.now;
  return log(d, ctx, 'family.ended');
}

// ---------- queries ----------

export function memberState(doc, memberId) {
  if (doc.family.status === 'ended') return 'ended';
  const m = findMember(doc, memberId);
  if (!m) return 'removed';
  return m.status === 'active' ? 'active' : 'paused';
}

export function memberProjects(doc, memberId) {
  const active = memberState(doc, memberId) === 'active';
  return doc.projects
    .filter((p) => findAccess(p, memberId))
    .map((p) => ({ projectId: p.projectId, name: p.name, open: active && p.status === 'active' && findAccess(p, memberId).status === 'active' }));
}

export const allowedProjectIds = (doc, memberId) => memberProjects(doc, memberId).filter((p) => p.open).map((p) => p.projectId);

export function ownerTargets(doc) {
  if (doc.family.status !== 'active') return [];
  const out = [];
  for (const p of doc.projects) {
    if (p.status !== 'active') continue;
    const names = p.access
      .filter((a) => a.status === 'active' && findMember(doc, a.memberId)?.status === 'active')
      .map((a) => findMember(doc, a.memberId).name);
    if (names.length) out.push({ projectId: p.projectId, name: listNames(names) });
  }
  return out;
}

export function activityFor(doc, { memberId, projectId } = {}) {
  return doc.activity
    .filter((e) => (!memberId || e.refs.memberId === memberId) && (!projectId || e.refs.projectId === projectId))
    .reverse();
}

// A Member who joined with a v1 invite (Project only): find them among the members with access to
// that Project, by name when several share it.
export function resolveLegacyMember(doc, { projectId, memberName }) {
  const p = findProject(doc, projectId);
  if (!p) return null;
  const norm = (s) => String(s ?? '').trim().toLowerCase();
  const candidates = p.access.map((a) => findMember(doc, a.memberId)).filter(Boolean);
  return candidates.find((m) => norm(m.name) === norm(memberName))?.id ?? null;
}

// ---------- validation (mirrors docs/schema/owner.schema.json) ----------

export function validateFamily(doc) {
  const errors = [];
  const check = (ok, msg) => ok || errors.push(msg);
  const isDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
  const isDateOrNull = (v) => v === null || isDate(v);
  if (!doc || typeof doc !== 'object') return ['not an object'];
  check(doc.schema === SCHEMA, 'schema must be claude-family/owner');
  check(doc.v === 1, 'v must be 1');
  check(isDate(doc.updatedAt), 'updatedAt must be a date');
  const f = doc.family;
  if (check(f && typeof f === 'object', 'family missing') === true) {
    check(typeof f.ownerName === 'string' && f.ownerName.length >= 1 && f.ownerName.length <= 40, 'family.ownerName invalid');
    check(['active', 'ended'].includes(f.status), 'family.status invalid');
    check(isDate(f.createdAt) && isDateOrNull(f.endedAt), 'family dates invalid');
    if (f.rules !== undefined) check(f.rules === null || (typeof f.rules === 'string' && f.rules.length <= 4000), 'family.rules must be text of at most 4000 characters');
  }
  if (check(Array.isArray(doc.members), 'members must be an array') === true) {
    doc.members.forEach((m, i) => {
      check(MEMBER_ID.test(m?.id ?? ''), `members[${i}].id invalid`);
      check(typeof m?.name === 'string' && m.name.length >= 1 && m.name.length <= 40, `members[${i}].name invalid`);
      check(STATUS.includes(m?.status), `members[${i}].status invalid`);
      check(isDate(m?.addedAt) && isDateOrNull(m?.deactivatedAt ?? null), `members[${i}] dates invalid`);
    });
  }
  if (check(Array.isArray(doc.projects), 'projects must be an array') === true) {
    doc.projects.forEach((p, i) => {
      check(UUID.test(p?.projectId ?? ''), `projects[${i}].projectId invalid`);
      check(typeof p?.name === 'string', `projects[${i}].name invalid`);
      check(STATUS.includes(p?.status), `projects[${i}].status invalid`);
      check(isDate(p?.sharedAt) && isDateOrNull(p?.deactivatedAt ?? null), `projects[${i}] dates invalid`);
      if (check(Array.isArray(p?.access), `projects[${i}].access must be an array`) === true) {
        p.access.forEach((a, j) => {
          check(MEMBER_ID.test(a?.memberId ?? ''), `projects[${i}].access[${j}].memberId invalid`);
          check(STATUS.includes(a?.status), `projects[${i}].access[${j}].status invalid`);
          check(isDate(a?.grantedAt) && isDateOrNull(a?.deactivatedAt ?? null), `projects[${i}].access[${j}] dates invalid`);
        });
      }
    });
  }
  if (check(Array.isArray(doc.activity) && doc.activity.length <= MAX_ACTIVITY, 'activity must be an array of at most 500') === true) {
    doc.activity.forEach((e, i) => {
      check(ACTIVITY_ID.test(e?.id ?? '') && isDate(e?.at) && ACTION.test(e?.action ?? ''), `activity[${i}] invalid`);
      check(e?.refs && typeof e.refs === 'object', `activity[${i}].refs missing`);
      if (e?.refs?.memberId !== undefined) check(MEMBER_ID.test(e.refs.memberId), `activity[${i}].refs.memberId invalid`);
      if (e?.refs?.projectId !== undefined) check(UUID.test(e.refs.projectId), `activity[${i}].refs.projectId invalid`);
      if (e?.note !== undefined) check(typeof e.note === 'string' && e.note.length <= 200, `activity[${i}].note invalid`);
    });
  }
  return errors;
}
