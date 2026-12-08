import { test } from 'vitest';
import assert from 'node:assert/strict';
import { migrateOwner } from '../src/lib/migrate.js';
import { validateFamily, allowedProjectIds, ownerTargets } from '../src/lib/family.js';

const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
const P2 = '1c0f3d52-6e8b-4a4f-8b32-7d9e3f5a8b21';

test('migrateOwner builds a valid family with one access per member', () => {
  let n = 0;
  const ctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-${(++n).toString(16).padStart(8, '0')}` };
  const doc = migrateOwner([{ name: 'Sam', projectId: P1 }, { name: 'Jo', projectId: P2 }], 'Alex', new Map([[P1, 'Study'], [P2, "Jo's space"]]), ctx);
  assert.deepEqual(validateFamily(doc), []);
  assert.equal(doc.family.ownerName, 'Alex');
  assert.deepEqual(doc.members.map((m) => m.name), ['Sam', 'Jo']);
  assert.deepEqual(doc.projects.map((p) => p.name), ['Study', "Jo's space"]);
  assert.deepEqual(allowedProjectIds(doc, doc.members[0].id), [P1]);
  assert.deepEqual(ownerTargets(doc), [{ projectId: P1, name: 'Sam' }, { projectId: P2, name: 'Jo' }]);
});

test('migrateOwner falls back to "{name}\'s space" when a Project name is unknown', () => {
  const ctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-0000000${p === 'm' ? 1 : 2}` };
  const doc = migrateOwner([{ name: 'Sam', projectId: P1 }], 'Alex', new Map(), ctx);
  assert.equal(doc.projects[0].name, "Sam's space");
});
