// Content-script entry on claude.ai (isolated world): relay for extension pages, pending sign-out,
// then the owner or member view.
import { handleRelay } from './lib/relay.js';
import { createStore } from './lib/storage.js';
import { runPendingSignOut } from './lib/signout.js';
import { markReady } from './page/dom.js';
import { createApi } from './lib/api.js';
import { startOwner } from './page/owner.js';
import { startMember } from './page/member.js';

const RELOAD_KEYS = ['role', 'members', 'memberProjectId'];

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
    .catch((e) => console.warn('[Claude Family] sign-out step failed', e));

  const config = await store.load();
  if (!config) return markReady(doc);
  const nav = {
    back: () => (win.history.length > 1 ? win.history.back() : win.location.assign('/')),
    replace: (path) => win.location.replace(path),
    reload: () => win.location.reload(),
  };

  if (config.role === 'owner') {
    try {
      const api = await getApi();
      const orgId = await api.getOrgId();
      const startOwner = await loadOwner();
      await startOwner({ config, api, orgId, win, doc, nav });
    } catch (e) {
      console.warn('[Claude Family] owner view failed to start', e);
      markReady(doc); // the owner view fails open
    }
    return;
  }

  const startMember = await loadMember();
  await startMember({ config, getApi, win, doc, nav, openSettings: () => chromeApi.runtime.sendMessage({ type: 'cf:openSettings' }) });
}
