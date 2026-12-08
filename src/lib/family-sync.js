// Keeps this browser's copy of owner.json fresh, and tells the page when what it shows must change.
import { readFamily, findFamilyProject } from './family-store.js';
import { ownerTargets, memberState, allowedProjectIds } from './family.js';

export async function syncFamily({ api, orgId, store, familyId }) {
  try {
    const doc = await readFamily(api, orgId, familyId);
    if (doc) {
      await store.setFamily(doc);
      return doc;
    }
  } catch (e) {
    // The Project is gone (the Owner restored into a new one): find it by name and follow it.
    if (e?.status === 404) {
      try {
        const moved = await findFamilyProject(api, orgId);
        const doc = moved && moved !== familyId ? await readFamily(api, orgId, moved) : null;
        if (doc) {
          await store.setFamily(doc);
          await store.setConfig({ familyId: moved });
          return doc;
        }
      } catch (e2) {
        console.warn('[Claude Family] family data lookup failed', e2);
      }
    }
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

// Member tabs: read owner.json when the page loads, when the tab comes back into view, and when the
// window gets focus. Switching back and forth (a burst) triggers at most one read every 5 minutes.
// No timer: a parked tab sees changes on its next look.
export function watchFamily({ initial, sync, key, onChange, win = globalThis, now = () => Date.now(), minGapMs = 5 * 60_000 }) {
  const start = key(initial);
  let done = false;
  let last = -Infinity;
  const check = async () => {
    if (done || win.document?.visibilityState === 'hidden' || now() - last < minGapMs) return;
    last = now();
    try {
      const next = await sync();
      if (!done && key(next) !== start) {
        stop();
        onChange(next);
      }
    } catch (e) {
      console.warn('[Claude Family] family check failed', e);
    }
  };
  const onVisible = () => check();
  win.document?.addEventListener('visibilitychange', onVisible);
  win.addEventListener('focus', onVisible);
  function stop() {
    done = true;
    win.document?.removeEventListener('visibilitychange', onVisible);
    win.removeEventListener('focus', onVisible);
  }
  win.setTimeout(check, 0);
  return stop;
}

// Owner tabs: no fetching. The console updates this browser's copy right after every change.
export function watchStoredFamily({ storage, initial, key, onChange }) {
  const start = key(initial);
  let done = false;
  storage.onChanged.addListener((changes) => {
    if (done || !('family' in changes)) return;
    const next = changes.family.newValue ?? null;
    if (key(next) !== start) {
      done = true;
      onChange(next);
    }
  });
}
