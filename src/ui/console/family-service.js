// The options console's handle on owner.json: read, change (re-read → mutate → write → cache), restore.
import { newId, newFamily } from '../../lib/family.js';

export const liveCtx = () => ({ now: new Date().toISOString(), newId });

export function createFamilyService({ callClaude, store, familyId, ctx = liveCtx }) {
  let id = familyId;
  let current = null;
  const write = async (doc) => {
    await callClaude('cf:writeFamily', { familyId: id, doc });
    await store.setFamily(doc);
    current = doc;
    return doc;
  };
  return {
    get familyId() {
      return id;
    },
    doc: () => current,
    useCached(doc) {
      current = doc;
    },
    async load() {
      current = id ? await callClaude('cf:readFamily', { familyId: id }) : null;
      if (current) await store.setFamily(current);
      return current;
    },
    // Owner actions: always start from the newest copy so another tab's change isn't lost.
    async apply(mutator) {
      const fresh = (await callClaude('cf:readFamily', { familyId: id })) ?? current;
      return write(mutator(fresh, ctx()));
    },
    // Reuse a "Family Spaces" Project that is empty or holds an ended family; never take over an active one.
    async create(docOrOwnerName) {
      const found = await callClaude('cf:findFamily');
      const there = found ? await callClaude('cf:readFamily', { familyId: found }) : null;
      if (there?.family.status === 'active') {
        throw Object.assign(new Error('Family Spaces is already set up on this account.'), { code: 'family-exists', familyId: found });
      }
      id = found ?? (await callClaude('cf:createFamily'));
      return write(typeof docOrOwnerName === 'string' ? newFamily(docOrOwnerName, ctx()) : docOrOwnerName);
    },
    // The data file is missing or damaged but the Project is there: write this browser's copy back.
    async restoreInto(familyId) {
      id = familyId;
      return write(await store.getFamily());
    },
    // The data Project was deleted on claude.ai: rebuild it from this browser's copy.
    async restore() {
      const cached = await store.getFamily();
      await this.create(cached);
      await store.setConfig({ familyId: id });
      return cached;
    },
  };
}
