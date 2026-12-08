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
    async create(docOrOwnerName) {
      id = await callClaude('cf:createFamily');
      return write(typeof docOrOwnerName === 'string' ? newFamily(docOrOwnerName, ctx()) : docOrOwnerName);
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
