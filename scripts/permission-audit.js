// Release gate: every permission in the built manifest must have a real call site, and every chrome.* API
// the code calls must be declared. Stores reject or slow-review extensions that ask for more than they use.

// permission → how its use shows up in compiled code
const RULES = {
  storage: /\bchrome\.storage\./,
  tabs: /\bchrome\.tabs\.(query|get|update|reload|sendMessage|remove|onUpdated|onActivated)\b/,
  alarms: /\bchrome\.alarms\./,
  scripting: /\bchrome\.scripting\./,
  cookies: /\bchrome\.cookies\./,
  notifications: /\bchrome\.notifications\./,
  contextMenus: /\bchrome\.contextMenus\./,
  webRequest: /\bchrome\.webRequest\./,
  identity: /\bchrome\.identity\./,
  downloads: /\bchrome\.downloads\./,
  history: /\bchrome\.history\./,
  bookmarks: /\bchrome\.bookmarks\./,
  offscreen: /\bchrome\.offscreen\./,
  sidePanel: /\bchrome\.sidePanel\./,
};

const hostOf = (pattern) => pattern.replace(/^\*?:?\/\//, '').replace(/^https?:\/\//, '').split('/')[0];

export function auditPermissions(manifest, sources) {
  const code = sources.join('\n');
  const declared = manifest.permissions ?? [];
  const unknown = declared.filter((p) => !RULES[p]);
  const unused = declared.filter((p) => RULES[p] && !RULES[p].test(code));
  const undeclared = Object.keys(RULES).filter((p) => !declared.includes(p) && RULES[p].test(code));
  const scriptHosts = (manifest.content_scripts ?? []).flatMap((c) => c.matches ?? []);
  for (const h of manifest.host_permissions ?? []) {
    if (!scriptHosts.includes(h) && !code.includes(hostOf(h))) unused.push(h);
  }
  return { unused, undeclared, unknown };
}
