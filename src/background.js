// Service worker: opens the welcome page on install, keeps a member browser's uninstall page pointed at
// claude.ai's logout, and signs a member out when the extension is turned back on (Chrome 155+).
import { createStore } from './lib/storage.js';
import { LOGOUT_URL, requestSignOut } from './lib/signout.js';

export const uninstallUrlFor = (role) => (role === 'member' ? LOGOUT_URL : '');

export function wireBackground(chromeApi) {
  const store = createStore(chromeApi.storage.local);
  const syncUninstallUrl = async () => {
    const cfg = await store.load();
    await chromeApi.runtime.setUninstallURL(uninstallUrlFor(cfg?.role ?? null));
  };

  chromeApi.runtime.onInstalled.addListener(async ({ reason }) => {
    const leftovers = reason === 'update' && (await store.hasLeftovers());
    if (leftovers) await store.clear(); // e.g. POC settings under the same extension ID
    if (reason === 'install' || leftovers) await chromeApi.tabs.create({ url: 'welcome.html' });
  });
  chromeApi.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== 'cf:openSettings') return;
    // A section (e.g. "settings" for Leave member mode) opens the console there.
    if (msg.section) chromeApi.tabs.create({ url: chromeApi.runtime.getURL(`options.html#${msg.section}`) });
    else chromeApi.runtime.openOptionsPage();
  });
  chromeApi.storage.onChanged.addListener((changes) => {
    if ('role' in changes) syncUninstallUrl();
  });
  chromeApi.runtime.onEnabled?.addListener(async () => {
    const cfg = await store.load();
    if (cfg?.role === 'member') await requestSignOut(chromeApi, store).catch(() => {});
  });
  syncUninstallUrl();
}
