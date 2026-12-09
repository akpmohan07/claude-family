// Test doubles shared across test files.

// Minimal chrome.* for extension code. Records calls; tabs.sendMessage answers via `reply(tabId, msg)`.
export function fakeChrome({ stored = {}, tabs = [], reply = async () => undefined, withOnEnabled = false } = {}) {
  const local = fakeArea(stored);
  const listeners = { message: [], installed: [], enabled: [] };
  const calls = { created: [], sent: [], uninstallUrls: [] };
  let nextId = 100;
  const chromeApi = {
    storage: { local, onChanged: local.onChanged },
    runtime: {
      id: 'test',
      getURL: (p) => `chrome-extension://test/${p}`,
      onMessage: { addListener: (fn) => listeners.message.push(fn) },
      onInstalled: { addListener: (fn) => listeners.installed.push(fn) },
      setUninstallURL: async (url) => void calls.uninstallUrls.push(url),
    },
    tabs: {
      query: async ({ url }) => tabs.filter((t) => !url || t.url.startsWith(url.replace('*', ''))),
      create: async (opts) => {
        const tab = { id: nextId++, url: opts.url, active: opts.active };
        tabs.push(tab);
        calls.created.push(opts);
        return tab;
      },
      sendMessage: async (tabId, msg) => {
        calls.sent.push({ tabId, msg });
        return reply(tabId, msg);
      },
    },
  };
  if (withOnEnabled) chromeApi.runtime.onEnabled = { addListener: (fn) => listeners.enabled.push(fn) };
  return { chromeApi, local, listeners, calls, tabs };
}

// fetch stand-in. routes: { 'METHOD /path?query' | '/path?query': { status?, body } | [pages...] }
export function fakeFetch(routes) {
  const served = {};
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, init });
    const u = new URL(url, 'https://claude.ai');
    const key = u.pathname + u.search;
    const method = (init.method ?? 'GET').toUpperCase();
    let route = routes[`${method} ${key}`] ?? routes[key] ?? routes[`${method} ${u.pathname}`] ?? routes[u.pathname];
    if (Array.isArray(route)) {
      const i = (served[u.pathname] = (served[u.pathname] ?? -1) + 1);
      route = route[Math.min(i, route.length - 1)];
    }
    if (!route) return new Response(JSON.stringify({ error: 'no route ' + key }), { status: 599 });
    const status = route.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(route.body ?? null), { status, headers: { 'content-type': 'application/json' } });
  };
  f.calls = calls;
  return f;
}

// In-memory stand-in for chrome.storage.local (promise API) with change listeners.
export function fakeArea(initial = {}) {
  const data = structuredClone(initial);
  const listeners = [];
  const emit = (changes) => listeners.forEach((fn) => fn(changes, 'local'));
  return {
    data,
    onChanged: { addListener: (fn) => listeners.push(fn) },
    async get(keys) {
      if (keys == null) return structuredClone(data);
      const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
      const out = {};
      for (const k of list) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) {
      const changes = {};
      for (const [k, v] of Object.entries(obj)) {
        changes[k] = { oldValue: data[k], newValue: v };
        data[k] = structuredClone(v);
      }
      emit(changes);
    },
    async remove(keys) {
      const changes = {};
      for (const k of typeof keys === 'string' ? [keys] : keys) {
        if (k in data) { changes[k] = { oldValue: data[k] }; delete data[k]; }
      }
      emit(changes);
    },
  };
}
