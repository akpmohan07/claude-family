// Content-script entry on claude.ai (isolated world): relay for extension pages, pending sign-out,
// then the owner or member view.
import { handleRelay } from './lib/relay.js';
import { createStore } from './lib/storage.js';
import { runPendingSignOut } from './lib/signout.js';
import { markReady } from './page/dom.js';
import { createApi } from './lib/api.js';
import { startOwner } from './page/owner.js';
import { startMember } from './page/member.js';
import { syncFamily, viewKey, watchFamily, watchStoredFamily } from './lib/family-sync.js';
import { ownerTargets } from './lib/family.js';
import { createGate } from './lib/gate.js';

// Family data changes reload the page through watchFamily; these config keys reload it directly.
const RELOAD_KEYS = ['role', 'familyId', 'memberId', 'members', 'memberProjectId'];

export async function main({
  chromeApi = chrome,
  doc = document,
  win = window,
  loadApi = async () => createApi(),
  loadOwner = async () => startOwner,
  loadMember = async () => startMember,
} = {}) {
  let apiPromise;
  const getApi = () => (apiPromise ??= loadApi());
  chromeApi.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    getApi().then((api) => handleRelay(msg, { api })).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  });
  chromeApi.storage.onChanged.addListener((changes) => {
    if (RELOAD_KEYS.some((k) => k in changes)) win.location.reload();
  });

  const store = createStore(chromeApi.storage.local);
  // A sign-out the extension asked for: click Log out on /logout, then confirm on the next page.
  getApi()
    .then((api) => runPendingSignOut({ doc, win, api, store }))
    .catch((e) => console.warn('[Family Spaces] sign-out step failed', e));

  const config = await store.load();
  if (!config) return markReady(doc);
  const nav = {
    back: () => (win.history.length > 1 ? win.history.back() : win.location.assign('/')),
    replace: (path) => win.location.replace(path),
    reload: () => win.location.reload(),
  };

  // owner.json: start from this browser's copy. Members re-read it on load, when the tab comes back into view
  // and on window focus; Owner tabs watch this browser's copy. Either way the page reloads when its view changes.
  let family = config.familyId ? await store.getFamily() : null;
  if (config.familyId) {
    const sync = async () => {
      const api = await getApi();
      return syncFamily({ api, orgId: await api.getOrgId(), store, familyId: config.familyId });
    };
    if (!family) family = await sync().catch(() => null);
    const watch = { initial: family, key: (d) => viewKey(d, config), onChange: () => win.location.reload() };
    if (config.role === 'owner') watchStoredFamily({ ...watch, storage: chromeApi.storage });
    else watchFamily({ ...watch, sync, win, gate: createGate(chromeApi.storage.local, 'family') });
  }

  if (config.role === 'owner') {
    try {
      const api = await getApi();
      const orgId = await api.getOrgId();
      const startOwner = await loadOwner();
      const members = family ? ownerTargets(family) : (config.members ?? []);
      await startOwner({ config: { ...config, members }, api, orgId, win, doc, nav, dataProjectId: config.familyId ?? null, store, gate: createGate(chromeApi.storage.local, 'chats') });
    } catch (e) {
      console.warn('[Family Spaces] owner view failed to start', e);
      markReady(doc); // the owner view fails open
    }
    return;
  }

  const startMember = await loadMember();
  const onSync = async () => {
    if (!config.familyId) return;
    const api = await getApi();
    const next = await syncFamily({ api, orgId: await api.getOrgId(), store, familyId: config.familyId });
    if (viewKey(next, config) !== viewKey(family, config)) win.location.reload();
  };
  await startMember({ config, family, store, onSync, gate: createGate(chromeApi.storage.local, 'chats'), getApi, win, doc, nav, openSettings: (section) => chromeApi.runtime.sendMessage({ type: 'cf:openSettings', section }) });
}
