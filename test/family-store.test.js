import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFamily, writeFamily, findFamilyProject, createFamilyProject, FAMILY_FILE, FAMILY_PROJECT_NAME } from '../src/lib/family-store.js';
import { newFamily } from '../src/lib/family.js';
import { handleRelay } from '../src/lib/relay.js';

const ctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-0000000${p === 'm' ? 1 : 2}` };
const doc = newFamily('Alex', ctx);

// In-memory claude.ai: one Project's knowledge files plus the calls made.
function fakeApi({ files = [], projects = [] } = {}) {
  let n = files.length;
  const calls = [];
  const api = {
    calls,
    files,
    getOrgId: async () => 'org1',
    listProjects: async () => projects,
    listDocs: async (org, pid) => (calls.push(['list', org, pid]), files.map((f) => ({ ...f }))),
    createDoc: async (org, pid, { file_name, content }) => {
      calls.push(['create', pid, file_name]);
      const f = { uuid: `d${++n}`, file_name, content, created_at: `2026-12-08T10:00:0${n}Z` };
      files.push(f);
      return { uuid: f.uuid };
    },
    deleteDoc: async (org, pid, id) => {
      calls.push(['delete', pid, id]);
      files.splice(files.findIndex((f) => f.uuid === id), 1);
    },
    createProject: async (org, name) => (calls.push(['createProject', name]), { uuid: 'fam1', name }),
    setProjectMemorySharing: async (org, pid, on) => calls.push(['memory', pid, on]),
    setProjectInstructions: async (org, pid, text) => calls.push(['instructions', pid, text]),
  };
  return api;
}

const file = (uuid, content, created_at, file_name = FAMILY_FILE) => ({ uuid, file_name, content: typeof content === 'string' ? content : JSON.stringify(content), created_at });
const later = (name) => ({ ...doc, family: { ...doc.family, ownerName: name } });

test('readFamily takes the newest valid copy', async () => {
  const api = fakeApi({ files: [file('a', later('Old'), '2026-12-08T09:00:00Z'), file('b', later('New'), '2026-12-08T09:30:00Z'), file('c', { x: 1 }, '2026-12-08T09:45:00Z', 'notes.json')] });
  assert.equal((await readFamily(api, 'org1', 'fam1')).family.ownerName, 'New');
});

test('readFamily skips invalid JSON and documents that fail validation', async () => {
  const api = fakeApi({ files: [file('a', later('Good'), '2026-12-08T09:00:00Z'), file('b', '{not json', '2026-12-08T09:10:00Z'), file('c', { ...doc, schema: 'x' }, '2026-12-08T09:20:00Z')] });
  assert.equal((await readFamily(api, 'org1', 'fam1')).family.ownerName, 'Good');
});

test('readFamily returns null when there is no copy', async () => {
  assert.equal(await readFamily(fakeApi(), 'org1', 'fam1'), null);
});

test('writeFamily creates then deletes every older copy (two existing → both deleted)', async () => {
  const api = fakeApi({ files: [file('a', doc, '2026-12-08T09:00:00Z'), file('b', doc, '2026-12-08T09:10:00Z'), file('k', 'keep', '2026-12-08T09:00:00Z', 'other.txt')] });
  await writeFamily(api, 'org1', 'fam1', later('Written'));
  const ops = api.calls.filter((c) => c[0] !== 'list').map((c) => c.slice(0, 1).concat(c.at(-1)));
  assert.deepEqual(ops[0], ['create', FAMILY_FILE]);
  assert.deepEqual(ops.slice(1).map((o) => o[1]).sort(), ['a', 'b']);
  assert.deepEqual(api.files.map((f) => f.file_name).sort(), ['other.txt', FAMILY_FILE]);
  assert.equal(JSON.parse(api.files.find((f) => f.file_name === FAMILY_FILE).content).family.ownerName, 'Written');
});

test('writeFamily refuses an invalid document and writes nothing', async () => {
  const api = fakeApi();
  await assert.rejects(writeFamily(api, 'org1', 'fam1', { ...doc, v: 2 }), /invalid/i);
  assert.deepEqual(api.calls, []);
});

test('findFamilyProject matches the exact name', async () => {
  const api = fakeApi({ projects: [{ uuid: 'x', name: 'Claude Family notes' }, { uuid: 'fam1', name: FAMILY_PROJECT_NAME }] });
  assert.equal(await findFamilyProject(api, 'org1'), 'fam1');
  assert.equal(await findFamilyProject(fakeApi(), 'org1'), null);
});

test('createFamilyProject turns memory sharing off and adds the data instructions', async () => {
  const api = fakeApi();
  assert.equal(await createFamilyProject(api, 'org1'), 'fam1');
  assert.deepEqual(api.calls[0], ['createProject', 'Claude Family']);
  assert.deepEqual(api.calls[1], ['memory', 'fam1', false]);
  assert.match(api.calls[2][2], /^\[Claude Family\] This Project holds Claude Family's settings\. Don't chat here\.$/);
});

test('relay cf:readFamily / cf:writeFamily / cf:findFamily / cf:createFamily map to the store with the org id', async () => {
  const api = fakeApi({ projects: [{ uuid: 'fam1', name: FAMILY_PROJECT_NAME }] });
  assert.deepEqual(await handleRelay({ type: 'cf:findFamily' }, { api }), { ok: true, data: 'fam1' });
  assert.deepEqual(await handleRelay({ type: 'cf:readFamily', familyId: 'fam1' }, { api }), { ok: true, data: null });
  assert.deepEqual(await handleRelay({ type: 'cf:writeFamily', familyId: 'fam1', doc }, { api }), { ok: true, data: null });
  assert.equal((await handleRelay({ type: 'cf:readFamily', familyId: 'fam1' }, { api })).data.family.ownerName, 'Alex');
  assert.deepEqual(await handleRelay({ type: 'cf:createFamily' }, { api }), { ok: true, data: 'fam1' });
  assert.ok(api.calls.some((c) => c[0] === 'list' && c[1] === 'org1'));
});

test('findFamilyProject prefers the Project with an active family when several share the name', async () => {
  const ended = { ...doc, family: { ...doc.family, status: 'ended' } };
  const byProject = { a: [], b: [file('x', ended, '2026-12-08T09:00:00Z')], c: [file('y', doc, '2026-12-08T09:00:00Z')] };
  const api = {
    listProjects: async () => ['a', 'b', 'c'].map((uuid) => ({ uuid, name: FAMILY_PROJECT_NAME })),
    listDocs: async (_o, pid) => byProject[pid],
  };
  assert.equal(await findFamilyProject(api, 'org1'), 'c');
  delete byProject.c;
  api.listProjects = async () => ['a', 'b'].map((uuid) => ({ uuid, name: FAMILY_PROJECT_NAME }));
  assert.equal(await findFamilyProject(api, 'org1'), 'b');
});
