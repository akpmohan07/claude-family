// Keeps this browser's copy of owner.json fresh, and tells the page when what it shows must change.
import { readFamily } from './family-store.js';
import { ownerTargets, memberState, allowedProjectIds } from './family.js';

export async function syncFamily({ api, orgId, store, familyId }) {
  try {
    const doc = await readFamily(api, orgId, familyId);
    if (doc) {
      await store.setFamily(doc);
      return doc;
    }
  } catch (e) {
    console.warn('[Claude Family] family data read failed', e);
  }
  return store.getFamily();
}

// What the current view depends on: changes here mean reload; new activity alone doesn't.
export function viewKey(doc, config) {
  if (!doc) return 'none';
  if (config.role === 'owner') return JSON.stringify(ownerTargets(doc));
  return JSON.stringify([memberState(doc, config.memberId), allowedProjectIds(doc, config.memberId)]);
}

export function watchFamily({ initial, intervalMs = 60_000, sync, key, onChange, timers = globalThis }) {
  const start = key(initial);
  let done = false;
  const check = async () => {
    if (done) return;
    try {
      const next = await sync();
      if (!done && key(next) !== start) {
        done = true;
        timers.clearInterval(timer);
        onChange(next);
      }
    } catch (e) {
      console.warn('[Claude Family] family check failed', e);
    }
  };
  const timer = timers.setInterval(check, intervalMs);
  timers.setTimeout(check, 0);
  return () => {
    done = true;
    timers.clearInterval(timer);
  };
}
