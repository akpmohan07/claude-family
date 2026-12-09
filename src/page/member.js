// Member view: claude.ai's own sidebar, filtered to their Project and its chats; every other page goes back
// to their Project; the memory switch is locked.
import { createChatCache } from '../lib/cache.js';
import { memberDecision, isAuthPath, parsePath } from '../lib/paths.js';
import { watchNavigation } from '../lib/router.js';
import { startupFailed, signedOutNotice, openSettingsLabel, pausedNotice, endedNotice, instructionsLockLabel } from '../lib/copy.js';
import { memberState, allowedProjectIds, resolveLegacyMember, familyRulesOf } from '../lib/family.js';
import { findFamilyProject, readFamily } from '../lib/family-store.js';
import { openGate } from '../lib/gate.js';
import { LANDMARKS } from './landmarks.js';
import { observe, markReady, setChecking, showBanner, showBlocked } from './dom.js';
import { lockMemoryToggle } from './memory-lock.js';
import { withFamilyBlock, withoutFamilyBlock } from '../lib/instructions.js';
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

export async function startMember({ config, family = null, store = null, getApi, win, doc, nav, openSettings = () => {}, onSync = async () => {}, gate = openGate, ensureDelayMs = 1500, pollMs = 500, retryDelaysMs = [300, 700, 1500] }) {
  const { ownerName } = config;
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
  const failed = (e) => {
    console.warn('[Family Spaces] member view failed to start', e);
    showBanner(doc, startupFailed());
    return stopped; // fail closed: the page stays hidden
  };
  let api, orgId;
  try {
    api = await getApi();
    if (!(await api.isSignedIn())) return waitForSignIn();
    orgId = await api.getOrgId();
  } catch (e) {
    return failed(e);
  }

  // Joined with a v1 invite (Project only): find themselves in the family data once, and remember it.
  let cfg = config;
  if (!cfg.familyId && cfg.memberProjectId) {
    try {
      const familyId = await findFamilyProject(api, orgId);
      const doc0 = familyId && (await readFamily(api, orgId, familyId));
      const memberId = doc0 && resolveLegacyMember(doc0, { projectId: cfg.memberProjectId, memberName: cfg.memberName });
      if (memberId) {
        await store?.setFamily(doc0);
        await store?.setConfig({ familyId, memberId });
        cfg = { ...cfg, familyId, memberId };
        family = doc0;
      } else if (doc0) {
        // The family data exists but no longer lists them: treat them as removed, never fall back open.
        cfg = { ...cfg, familyId, memberId: null };
        family = doc0;
      }
    } catch (e) {
      console.warn('[Family Spaces] could not find the family data yet', e);
    }
  }

  // Which Projects they may open: from the family data, or their one Project if the Owner hasn't moved to it yet.
  let projectIds;
  if (cfg.familyId) {
    if (!family) return failed(new Error('no family data yet'));
    const state = memberState(family, cfg.memberId);
    projectIds = allowedProjectIds(family, cfg.memberId);
    if (state !== 'active' || !projectIds.length) {
      showBlocked(doc, state === 'ended' ? endedNotice() : pausedNotice(), leaveAction);
      markReady(doc);
      return stopped;
    }
  } else {
    projectIds = [cfg.memberProjectId];
  }
  // One Project: straight to it. Several: claude.ai's Projects list, filtered to theirs.
  const home = projectIds.length > 1 ? '/projects' : `/project/${projectIds[0]}`;

  // Their chat IDs are saved between page loads; lists are re-fetched only when nothing is saved or the
  // shared 5-minute gate is open. A chat not in the lists is still checked when they open it.
  const saved = await Promise.all(projectIds.map(async (pid) => (await store?.getChatIds(pid)) ?? null));
  const caches = projectIds.map((pid, i) => createChatCache({
    load: async () => (await api.listProjectChats(orgId, pid)).map((c) => c.uuid),
    saved: saved[i] ?? [],
    onSave: (ids) => store?.setChatIds(pid, ids),
  }));
  if (saved.some((s) => s === null) || (await gate.pass())) {
    try {
      await Promise.all(caches.map((c) => c.refresh()));
    } catch (e) {
      return failed(e);
    }
  }
  const cache = { has: (id) => caches.some((c) => c.has(id)), add: (id) => caches[0].add(id), ids: () => caches.flatMap((c) => c.ids()), refresh: () => Promise.all(caches.map((c) => c.refresh())) };
  const isOwn = (t) => (t.kind === 'project' && projectIds.includes(t.id)) || (t.kind === 'chat' && cache.has(t.id));
  const hide = (n) => n.classList.add('cf-hidden');
  // Menu items get their classes rewritten on hover, so hide them with an inline style too.
  const hideHard = (n) => {
    hide(n);
    n.style.setProperty('display', 'none', 'important');
  };

  // Change a page-owned text box the way typing would, so claude.ai's own code sees the new value.
  const setBoxValue = (box, value) => {
    Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set.call(box, value);
    box.dispatchEvent(new win.Event('input', { bubbles: true }));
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
    applyRules(doc, memberCss({ projectIds, chatIds: cache.ids() }));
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
    // Instructions: the Family Spaces block shows read-only above claude.ai's box, which keeps only the
    // member's own text. Saving stores just that text; the block is put back right after (onSaveInstructions).
    for (const dialog of doc.querySelectorAll('[role="dialog"]')) {
      const box = dialog.querySelector('textarea');
      if (!box || !/instructions/i.test(dialog.textContent)) continue;
      if (!dialog.querySelector('.cf-instructions-lock')) {
        const panel = doc.createElement('div');
        panel.className = 'cf-instructions-lock';
        const label = doc.createElement('b');
        label.textContent = instructionsLockLabel();
        const rules = doc.createElement('div');
        rules.textContent = familyRulesOf(family);
        panel.append(label, rules);
        box.before(panel);
      }
      const own = withoutFamilyBlock(box.value);
      if (own !== box.value.trim()) setBoxValue(box, own);
    }
    for (const b of doc.querySelectorAll('button')) {
      if (b.textContent.trim() === 'New project') hideHard(b);
    }
    renderAccountChip(doc, {
      memberName: config.memberName,
      onOpen: openSettings,
      onSync: async () => {
        await onSync(); // family data (reloads the page if their access changed)
        await cache.refresh(); // chat lists, regardless of the gate
        apply();
      },
    });
  };

  const ownChat = async (id) => {
    for (let i = 0; ; i++) {
      try {
        return projectIds.includes(await api.getChatProject(orgId, id));
      } catch (e) {
        if (e?.status !== 404 || i >= retryDelaysMs.length) throw e;
        await new Promise((r) => win.setTimeout(r, retryDelaysMs[i]));
      }
    }
  };

  const decide = async (path) => {
    const d = memberDecision(path, { projectIds, hasChat: (id) => cache.has(id) });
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
      console.warn('[Family Spaces] chat check failed', e);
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
  const onVisible = async () => {
    if (doc.visibilityState === 'hidden' || !(await gate.pass())) return;
    await cache.refresh().then(apply).catch(() => {});
  };
  // After a member saves the instructions, put the Family Spaces lines back on top if they were changed.
  const onSaveInstructions = (e) => {
    const b = e.target instanceof win.Element && e.target.closest('button');
    if (!b || b.textContent.trim() !== 'Save instructions') return;
    const { kind, id } = parsePath(win.location.pathname);
    if (kind !== 'project' || !projectIds.includes(id)) return;
    win.setTimeout(async () => {
      try {
        const { prompt_template: text = '' } = await api.getProject(orgId, id);
        const next = withFamilyBlock(text, familyRulesOf(family));
        if (next !== text) await api.setProjectInstructions(orgId, id, next);
      } catch (err) {
        console.warn('[Family Spaces] could not restore the instructions', err);
      }
    }, ensureDelayMs);
  };
  doc.addEventListener('click', onSaveInstructions, true);
  doc.addEventListener('visibilitychange', onVisible);
  win.addEventListener('focus', onVisible);

  return {
    stop() {
      stopObserving();
      stopWatching();
      doc.removeEventListener('visibilitychange', onVisible);
      win.removeEventListener('focus', onVisible);
      doc.removeEventListener('click', onSaveInstructions, true);
    },
  };
}
