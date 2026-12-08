// An Owner set up before the family data (members kept per browser, one Project each) → owner.json.
import { newFamily, addMember, shareProject, grantAccess } from './family.js';
import { projectLabel } from './copy.js';

export function migrateOwner(legacyMembers, ownerName, projectNames, ctx) {
  let doc = newFamily(ownerName, ctx);
  for (const m of legacyMembers) {
    const r = addMember(doc, m.name, ctx);
    doc = shareProject(r.doc, { projectId: m.projectId, name: projectNames.get(m.projectId) ?? projectLabel(m.name) }, ctx);
    doc = grantAccess(doc, r.memberId, m.projectId, ctx);
  }
  return doc;
}
