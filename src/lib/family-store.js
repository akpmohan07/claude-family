// owner.json as a knowledge file in the "Family Spaces" data Project (rules: docs/schema/README.md).
// Update = create the new copy, then delete every older copy; readers take the newest valid copy.
import { validateFamily } from './family.js';
import { familyDataInstructions } from './copy.js';

export const FAMILY_PROJECT_NAME = 'Family Spaces';
// Families set up before the rename keep their "Claude Family" data Project.
export const FAMILY_PROJECT_NAMES = [FAMILY_PROJECT_NAME, 'Claude Family'];
export const FAMILY_FILE = 'owner.json';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

// Several family data Projects can exist (an ended family, an interrupted setup): prefer an active
// family, then any valid one, then the first.
export async function findFamilyProject(api, orgId) {
  const ids = (await api.listProjects(orgId)).filter((p) => FAMILY_PROJECT_NAMES.includes(p.name)).map((p) => p.uuid);
  if (ids.length < 2) return ids[0] ?? null;
  const docs = await Promise.all(ids.map((id) => readFamily(api, orgId, id).catch(() => null)));
  const active = ids.find((_, i) => docs[i]?.family.status === 'active');
  return active ?? ids.find((_, i) => docs[i]) ?? ids[0];
}

export async function createFamilyProject(api, orgId) {
  const { uuid } = await api.createProject(orgId, FAMILY_PROJECT_NAME);
  await api.setProjectMemorySharing(orgId, uuid, false);
  await api.setProjectInstructions(orgId, uuid, familyDataInstructions());
  return uuid;
}

const familyFiles = async (api, orgId, familyId) =>
  (await api.listDocs(orgId, familyId)).filter((f) => f.file_name === FAMILY_FILE).sort((a, b) => b.created_at.localeCompare(a.created_at));

export async function readFamily(api, orgId, familyId) {
  for (const f of await familyFiles(api, orgId, familyId)) {
    const doc = parse(f.content);
    if (doc && validateFamily(doc).length === 0) return doc;
  }
  return null;
}

export async function writeFamily(api, orgId, familyId, doc) {
  const errors = validateFamily(doc);
  if (errors.length) throw new Error(`Family data is invalid: ${errors.join('; ')}`);
  const older = await familyFiles(api, orgId, familyId);
  await api.createDoc(orgId, familyId, { file_name: FAMILY_FILE, content: JSON.stringify(doc) });
  for (const f of older) await api.deleteDoc(orgId, familyId, f.uuid);
}
