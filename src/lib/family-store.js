// owner.json as a knowledge file in the "Claude Family" data Project (rules: docs/schema/README.md).
// Update = create the new copy, then delete every older copy; readers take the newest valid copy.
import { validateFamily } from './family.js';
import { familyDataInstructions } from './copy.js';

export const FAMILY_PROJECT_NAME = 'Claude Family';
export const FAMILY_FILE = 'owner.json';

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export async function findFamilyProject(api, orgId) {
  return (await api.listProjects(orgId)).find((p) => p.name === FAMILY_PROJECT_NAME)?.uuid ?? null;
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
