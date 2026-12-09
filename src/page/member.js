// Member view: claude.ai's own sidebar, filtered to their Project and its chats; every other page goes back
// to their Project; the memory switch is locked.
import { createChatCache } from '../lib/cache.js';
import { memberDecision, isAuthPath, parsePath } from '../lib/paths.js';
import { watchNavigation } from '../lib/router.js';
import { startupFailed, memberNotice, signedOutNotice, openSettingsLabel } from '../lib/copy.js';
import { spaceStatus } from '../lib/space-status.js';
import { LANDMARKS } from './landmarks.js';
import { observe, markReady, setChecking, showBanner } from './dom.js';
import { lockMemoryToggle, lockInstructions } from './memory-lock.js';
import { memberCss, applyRules } from './rules.js';
import { renderAccountChip } from './account-chip.js';

const COLLAPSE = '[aria-label="Hide sidebar"], [aria-label="Show sidebar"]';
// Chat menu items a member must not use (matched by text; claude.ai adds shortcut letters after some labels).
const BLOCKED_MENU = /^(Change project|Add to project|Remove from project|Move to section)/;


const targetOf = (a) => {
  try {
    return parsePath(new URL(a.getAttribute('href'), 'https://claude.ai').pathname);
  } catch {
    return { kind: 'other' };
  }
};

export async function startMember({ config, getApi, win, doc, nav, openSettings = () => {}, refreshMs = 60_000, pollMs = 500, retryDelaysMs = [300, 700, 1500] }) {
  const { ownerName, memberProjectId: projectId } = config;
  const home = `/project/${projectId}`;
  const stopped = { stop() {} };
  doc.documentElement.classList.add('cf-member');

  // Sign-in pages, or signed out: let claude.ai's own sign-in run untouched, and reload once it
  // leaves the sign-in pages (claude.ai may finish sign-in without a full page load).
  const leaveAction = { label: openSettingsLabel(), onClick: () => openSettings() };
  const waitForSignIn = () => {
    markReady(doc);
    showBanner(doc, signedOutNotice(ownerName), leaveAction);
    let sawAuth = false;
    let stop = () => {};
    stop = watchNavigation(win, (path) => {
      if (isAuthPath(path)) sawAuth = true;
      else if (sawAuth) {
        stop();
        nav.reload();
      }
    }, { pollMs });
    return { stop: () => stop() };
  };
  if (isAuthPath(win.location.pathname)) return waitForSignIn();
  let api, orgId, chats;
  try {
    api = await getApi();
    if (!(await api.isSignedIn())) return waitForSignIn();
    orgId = await api.getOrgId();
    chats = await api.listProjectChats(orgId, projectId);
  } catch (e) {
    console.warn('[Claude Family] member view failed to start', e);
    showBanner(doc, startupFailed());
    return stopped; // fail closed: the page stays hidden
  }

  // The owner tells this browser "ended" or "removed" through the Project's instructions.
  const checkStatus = async () => {
    try {
      const status = spaceStatus((await api.getProject(orgId, projectId)).prompt_template);
      if (status === 'ended' || status === 'removed') showBanner(doc, memberNotice(status, ownerName), leaveAction);
    } catch (e) {
      console.warn('[Claude Family] status check failed', e);
    }
  };
  await checkStatus();

  const cache = createChatCache({ load: async () => (chats = await api.listProjectChats(orgId, projectId)).map((c) => c.uuid) });
  chats.forEach((c) => cache.add(c.uuid));
  const isOwn = (t) => (t.kind === 'project' && t.id === projectId) || (t.kind === 'chat' && cache.has(t.id));
  const hide = (n) => n.classList.add('cf-hidden');
  // Menu items get their classes rewritten on hover, so hide them with an inline style too.
  const hideHard = (n) => {
    hide(n);
    n.style.setProperty('display', 'none', 'important');
  };

  const apply = () => {
    // claude.ai's sidebar: only their Project and its chats.
    for (const bar of doc.querySelectorAll(LANDMARKS.sidebarAll)) {
      const kept = [];
      for (const a of bar.querySelectorAll('a[href]')) {
        const item = a.closest('li') ?? a;
        if (isOwn(targetOf(a))) kept.push(item);
        else hide(item);
      }
      for (const b of bar.querySelectorAll('button, [role="button"]')) {
        if (!b.matches(COLLAPSE) && !kept.some((item) => item.contains(b))) hide(b);
      }
      // Leftover labels and drop zones ("Drag chats or docs here", section counts) outside their own rows.
      for (const n of bar.querySelectorAll('*')) {
        if (n.children.length || !n.textContent.trim()) continue;
        if (kept.some((item) => item.contains(n)) || n.closest(COLLAPSE)) continue;
        hide(n);
      }
    }
    applyRules(doc, memberCss({ projectId, chatIds: cache.ids() }));
    // Everywhere else (search, dialogs, lists): hide links to anyone else's chats or Projects, and new-chat entry points.
    for (const n of doc.querySelectorAll(LANDMARKS.newChat)) hide(n);
    for (const a of doc.querySelectorAll('a[href*="/chat/"], a[href*="/project/"]')) {
      const t = targetOf(a);
      if ((t.kind === 'chat' || t.kind === 'project') && !isOwn(t)) hide(a.closest('li') ?? a);
    }
    for (const item of doc.querySelectorAll('[role="menuitem"]')) {
      if (BLOCKED_MENU.test(item.textContent.trim())) hideHard(item);
    }
    lockMemoryToggle(doc, { ownerName });
    lockInstructions(doc, { ownerName });
    renderAccountChip(doc, { memberName: config.memberName, onOpen: openSettings });
  };

  const ownChat = async (id) => {
    for (let i = 0; ; i++) {
      try {
        return (await api.getChatProject(orgId, id)) === projectId;
      } catch (e) {
        if (e?.status !== 404 || i >= retryDelaysMs.length) throw e;
        await new Promise((r) => win.setTimeout(r, retryDelaysMs[i]));
      }
    }
  };

  const decide = async (path) => {
    const d = memberDecision(path, { projectId, hasChat: (id) => cache.has(id) });
    if (d === 'redirect') {
      setChecking(doc, true); // keep the page covered while it leaves
      return nav.replace(home);
    }
    if (d === 'allow') return setChecking(doc, false);
    const id = parsePath(path).id;
    setChecking(doc, true);
    let mine = false;
    try {
      mine = await ownChat(id);
    } catch (e) {
      console.warn('[Claude Family] chat check failed', e);
    }
    if (win.location.pathname !== path) return;
    if (!mine) return nav.replace(home); // fail closed
    cache.add(id);
    setChecking(doc, false);
    apply();
  };

  apply();
  const stopObserving = observe(doc.body, apply);
  const stopWatching = watchNavigation(win, decide, { pollMs });
  markReady(doc);
  const timer = win.setInterval(() => cache.refresh().then(apply).catch(() => {}).then(checkStatus), refreshMs);

  return {
    stop() {
      stopObserving();
      stopWatching();
      win.clearInterval(timer);
    },
  };
}
