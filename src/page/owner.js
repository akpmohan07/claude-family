// Owner view: hide every member's chats, label member Projects on /projects, pause before opening one.
import { createChatCache } from '../lib/cache.js';
import { ownerDecision, parsePath } from '../lib/paths.js';
import { watchNavigation } from '../lib/router.js';
import { hideOwnerItems, observe, markReady, setChecking } from './dom.js';
import { labelMemberProjects } from './project-labels.js';
import { showPause, removePause } from './pause.js';
import { ownerCss, applyRules } from './rules.js';
import { openGate } from '../lib/gate.js';
import { familyDataLabel } from '../lib/copy.js';

// store/gate: chat IDs saved between page loads, and the shared 5-minute gate for every list fetch.
export async function startOwner({ config, api, orgId, win, doc, nav, dataProjectId = null, store = null, gate = openGate, pollMs = 500 }) {
  const { members } = config;
  const saved = new Map(await Promise.all(members.map(async (m) => [m.projectId, (await store?.getChatIds(m.projectId)) ?? null])));
  const caches = new Map(members.map((m) => [m.projectId, createChatCache({
    load: () => api.listProjectChats(orgId, m.projectId).then((cs) => cs.map((c) => c.uuid)),
    saved: saved.get(m.projectId) ?? [],
    onSave: (ids) => store?.setChatIds(m.projectId, ids),
  })]));
  const otherChats = new Set();
  const allowedOnce = new Set();
  const memberProjectIds = new Set(members.map((m) => m.projectId));
  let memberProjectNames = new Set();

  const memberOfChat = (id) => {
    for (const m of members) if (caches.get(m.projectId).has(id)) return m;
    return otherChats.has(id) ? null : undefined;
  };
  const refreshAll = async () => {
    const results = await Promise.allSettled([...caches.values()].map((c) => c.refresh()));
    for (const r of results) if (r.status === 'rejected') console.warn('[Family Spaces] chat list failed', r.reason);
  };
  const record = (id, projectId) => {
    const member = members.find((m) => m.projectId === projectId);
    if (member) caches.get(member.projectId).add(id);
    else otherChats.add(id);
  };
  const pending = new Set();
  let classifying = false;
  const classify = async () => {
    if (classifying) return;
    classifying = true;
    while (pending.size) {
      const [id] = pending;
      pending.delete(id);
      if (memberOfChat(id) !== undefined) continue;
      try {
        record(id, await api.getChatProject(orgId, id));
      } catch (e) {
        console.warn('[Family Spaces] chat check failed', e);
        otherChats.add(id); // the owner view fails open
      }
      apply();
    }
    classifying = false;
  };
  const apply = () => {
    const onProjectsPage = win.location.pathname === '/projects';
    hideOwnerItems(doc, {
      isMemberChat: (id) => !!memberOfChat(id),
      isUnknownChat: (id) => memberOfChat(id) === undefined,
      onUnknown: (id) => {
        pending.add(id);
        classify();
      },
      memberProjectIds,
      memberProjectNames,
      onProjectsPage,
    });
    if (onProjectsPage) labelMemberProjects(doc, dataProjectId ? [...members, { projectId: dataProjectId, label: familyDataLabel(), tooltip: familyDataLabel() }] : members);
    const here = parsePath(win.location.pathname);
    applyRules(doc, ownerCss({
      memberChatIds: [...caches.values()].flatMap((c) => c.ids()),
      memberProjectIds: [...memberProjectIds],
      scopeToSidebar: here.kind !== 'other' && allowedOnce.has(here.id), // the owner opened a member page after asking
    }));
  };

  const decide = async (path) => {
    const d = ownerDecision(path, { members, memberOfChat, allowedOnce });
    if (d.action === 'allow') {
      removePause(doc);
      setChecking(doc, false);
      return;
    }
    if (d.action === 'pause') return pauseFor(d.member, parsePath(path).id);
    const id = parsePath(path).id;
    setChecking(doc, true);
    try {
      const projectId = await api.getChatProject(orgId, id);
      const member = members.find((m) => m.projectId === projectId);
      if (member) caches.get(member.projectId).add(id);
      else otherChats.add(id);
    } catch (e) {
      console.warn('[Family Spaces] chat check failed', e);
      otherChats.add(id); // fail open for the owner
    }
    setChecking(doc, false);
    if (win.location.pathname === path) decide(path);
  };

  const pauseFor = (member, id) => {
    setChecking(doc, false);
    showPause(doc, {
      member,
      onBack: () => {
        removePause(doc);
        nav.back();
      },
      onOpen: () => {
        allowedOnce.add(id);
        removePause(doc);
        apply();
      },
    });
  };

  // Fetch only when there is nothing saved yet, or the shared gate is open. Chats not in the lists are
  // still checked one by one as they appear, so a closed gate never shows a member's chat.
  const fetchAll = async () => {
    await refreshAll();
    try {
      for (const c of await api.listRecentChats(orgId)) record(c.uuid, c.projectId);
    } catch (e) {
      console.warn('[Family Spaces] recent chats failed', e);
    }
    api.listProjects(orgId)
      .then((ps) => {
        memberProjectNames = new Set(ps.filter((p) => memberProjectIds.has(p.uuid)).map((p) => p.name));
        apply();
      })
      .catch(() => {});
  };
  const nothingSaved = members.some((m) => saved.get(m.projectId) === null);
  if (nothingSaved || (await gate.pass())) await fetchAll();
  apply();
  const stopObserving = observe(doc.body, apply);
  const stopWatching = watchNavigation(win, (path) => {
    apply();
    decide(path);
  }, { pollMs });
  markReady(doc);
  const onVisible = async () => {
    if (doc.visibilityState === 'hidden' || !(await gate.pass())) return;
    await refreshAll();
    apply();
    decide(win.location.pathname);
  };
  doc.addEventListener('visibilitychange', onVisible);
  win.addEventListener('focus', onVisible);

  return {
    stop() {
      doc.removeEventListener('visibilitychange', onVisible);
      win.removeEventListener('focus', onVisible);
      stopObserving();
      stopWatching();
    },
  };
}
