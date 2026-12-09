import '../../src/ui/theme.css';
import '../../src/ui/explainer.css';
import '../../src/ui/welcome.css';
import '../../src/ui/console/console.css';
import { renderConsole } from '../../src/ui/console/index.js';
import { createStore } from '../../src/lib/storage.js';
import { callClaude } from '../../src/lib/relay.js';
import { requestSignOut } from '../../src/lib/signout.js';

const store = createStore(chrome.storage.local);
renderConsole(document.getElementById('box'), {
  store,
  callClaude: (type, payload) => callClaude(chrome, type, payload),
  requestSignOut: () => requestSignOut(chrome, store),
  openLogoutAll: () => chrome.tabs.create({ url: 'https://claude.ai/settings/account', active: true }),
  openWelcome: () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }),
  openClaude: (path) => chrome.tabs.create({ url: `https://claude.ai${path}`, active: true }),
});
