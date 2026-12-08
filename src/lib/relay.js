// Extension pages never fetch claude.ai themselves: they message the content script in a claude.ai tab,
// which calls the API with the page's own login.

export class RelayError extends Error {
  constructor(message, { signedOut = false } = {}) {
    super(message);
    this.signedOut = signedOut;
  }
}

const isSignedOutError = (e) => e?.code === 'account_session_invalid';

import { INSTRUCTIONS_MARKER, spaceInstructions } from './copy.js';
import { spaceStatus, withStatus } from './space-status.js';

// ---------- content-script side ----------
export async function handleRelay(msg, { api }) {
  const withOrg = async (fn) => fn(await api.getOrgId());
  const handlers = {
    'cf:isSignedIn': () => api.isSignedIn(),
    'cf:accountName': () => api.getAccountName(),
    'cf:listProjects': () => withOrg((org) => api.listProjects(org)),
    'cf:createProject': () => withOrg((org) => api.createProject(org, msg.name)),
    'cf:setMemory': () => withOrg((org) => api.setProjectMemorySharing(org, msg.projectId, msg.enabled)),
    'cf:projectChats': () => withOrg((org) => api.listProjectChats(org, msg.projectId)),
    // A member's space: memory sharing off, and privacy instructions added once (existing instructions kept).
    'cf:protectSpace': () => withOrg(async (org) => {
      await api.setProjectMemorySharing(org, msg.projectId, false);
      const { prompt_template: existing = '' } = await api.getProject(org, msg.projectId);
      if (!existing.includes(INSTRUCTIONS_MARKER)) {
        const text = spaceInstructions(msg.memberName);
        await api.setProjectInstructions(org, msg.projectId, existing.trim() ? `${text}\n\n${existing}` : text);
      }
      return null;
    }),
    // Tell the other side something happened (ended / removed / left) via the Project's instructions.
    'cf:spaceStatus': () => withOrg(async (org) => spaceStatus((await api.getProject(org, msg.projectId)).prompt_template)),
    'cf:markSpace': () => withOrg(async (org) => {
      const { prompt_template: existing = '' } = await api.getProject(org, msg.projectId);
      await api.setProjectInstructions(org, msg.projectId, withStatus(existing, msg.status, msg.note));
      return null;
    }),
  };
  const handler = handlers[msg?.type];
  if (!handler) return { ok: false, error: 'unknown message' };
  try {
    return { ok: true, data: await handler() };
  } catch (e) {
    return isSignedOutError(e) ? { ok: false, error: e.message, signedOut: true } : { ok: false, error: e.message };
  }
}

// ---------- extension-page side ----------
export async function callClaude(chromeApi, type, payload = {}, { retries = 20, delayMs = 300 } = {}) {
  const [existing] = await chromeApi.tabs.query({ url: 'https://claude.ai/*' });
  const tab = existing ?? (await chromeApi.tabs.create({ url: 'https://claude.ai/', active: false }));
  let lastError = 'claude.ai did not answer.';
  let reloaded = false;
  for (let i = 0; i < retries; i++) {
    try {
      const reply = await chromeApi.tabs.sendMessage(tab.id, { type, ...payload });
      if (reply) {
        if (reply.ok) return reply.data;
        throw new RelayError(reply.error, { signedOut: !!reply.signedOut });
      }
    } catch (e) {
      if (e instanceof RelayError) throw e;
      lastError = e.message;
      // A tab opened before the extension was installed has no content script: reload it once.
      if (!reloaded && /Receiving end does not exist|Could not establish connection/.test(e.message) && chromeApi.tabs.reload) {
        reloaded = true;
        await chromeApi.tabs.reload(tab.id);
      }
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new RelayError(lastError);
}

// After setup changes, make every open claude.ai tab pick up the new view (and get the content script).
export async function reloadClaudeTabs(chromeApi) {
  for (const t of await chromeApi.tabs.query({ url: 'https://claude.ai/*' })) await chromeApi.tabs.reload(t.id);
}
