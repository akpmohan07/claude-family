import { test } from 'vitest';
import assert from 'node:assert/strict';
import { hideOwnerItems } from '../src/page/dom.js';
import { labelMemberProjects } from '../src/page/project-labels.js';
import { showPause, removePause } from '../src/page/pause.js';
import { startOwner } from '../src/page/owner.js';
import { makeDom, tick } from './helpers/dom.js';
import { claudePage, members, chatsByProject } from './helpers/fixtures.js';

const hidden = (doc, id) => doc.getElementById(id).classList.contains('cf-hidden');
const isMemberChat = (id) => id === 'm1' || id === 'm2';

test('hides member chats everywhere and member Projects outside the Projects page', () => {
  const { doc } = makeDom(claudePage, 'https://claude.ai/new');
  hideOwnerItems(doc, { isMemberChat, memberProjectIds: new Set(['p1', 'p2']), memberProjectNames: new Set(['Sam Professional Development']), onProjectsPage: false });
  for (const id of ['sb-m1', 'sb-m2', 'sr-m1', 'sb-p1', 'sb-p2', 'opt-p1']) assert.ok(hidden(doc, id), id);
  for (const id of ['sb-o1', 'sr-o1', 'sb-p9', 'opt-p9', 'card-p9']) assert.ok(!hidden(doc, id), id);
});

test('on the Projects page member cards stay visible but sidebar entries are hidden', () => {
  const { doc } = makeDom(claudePage, 'https://claude.ai/projects');
  hideOwnerItems(doc, { isMemberChat, memberProjectIds: new Set(['p1', 'p2']), memberProjectNames: new Set(), onProjectsPage: true });
  assert.ok(!doc.querySelector('#card-p1 a').classList.contains('cf-hidden'));
  assert.ok(!hidden(doc, 'card-p1'));
  assert.ok(hidden(doc, 'sb-p1'));
});

test('labels member Project cards with whose space it is', () => {
  const { doc } = makeDom(claudePage, 'https://claude.ai/projects');
  assert.equal(labelMemberProjects(doc, members), 2);
  assert.equal(labelMemberProjects(doc, members), 2);
  const card = doc.querySelector('#card-p2 a');
  assert.equal(card.querySelectorAll('.cf-badge').length, 1);
  assert.equal(card.querySelector('.cf-badge').textContent, "Jo's space");
  assert.equal(card.title, "This is Jo's space. Ask Jo before opening it.");
  assert.equal(doc.querySelector('#card-p9 .cf-badge'), null);
  assert.equal(doc.querySelector('#sb-p1 .cf-badge'), null);
});

test('pause names the member, focuses Go back, and is not duplicated', () => {
  const { doc } = makeDom(claudePage);
  let back = 0, open = 0;
  showPause(doc, { member: members[1], onBack: () => back++, onOpen: () => open++ });
  showPause(doc, { member: members[1], onBack: () => back++, onOpen: () => open++ });
  const p = doc.querySelectorAll('#cf-pause');
  assert.equal(p.length, 1);
  assert.equal(p[0].getAttribute('role'), 'dialog');
  assert.equal(p[0].getAttribute('aria-modal'), 'true');
  assert.match(p[0].textContent, /These are Jo's chats\./);
  assert.match(p[0].textContent, /Have you asked Jo\?/);
  assert.equal(doc.activeElement.textContent, 'Go back');
  [...p[0].querySelectorAll('button')].find((b) => b.textContent === "I've asked Jo — open").click();
  assert.equal(open, 1);
  removePause(doc);
  assert.equal(doc.getElementById('cf-pause'), null);
});

function ownerApi(over = {}) {
  return {
    listProjectChats: async (_org, pid) => (chatsByProject[pid] ?? []).map((uuid) => ({ uuid })),
    listProjects: async () => [{ uuid: 'p1', name: 'Sam Professional Development' }, { uuid: 'p2', name: 'Jo stuff' }],
    listRecentChats: async () => [],
    getChatProject: async (_org, id) => ({ x2: 'p2', o9: null })[id] ?? null,
    ...over,
  };
}

async function startAt(path, over = {}) {
  const { win, doc } = makeDom(claudePage, 'https://claude.ai' + path);
  const nav = { backs: 0, back() { this.backs++; } };
  const config = { role: 'owner', ownerName: 'Alex', members };
  const handle = await startOwner({ config, api: ownerApi(over), orgId: 'org1', win, doc, nav, pollMs: 10 });
  const go = async (p) => { win.history.pushState({}, '', p); win.dispatchEvent(new win.Event('cf:navigate')); await tick(15); };
  return { win, doc, nav, handle, go };
}

test('starting on a member chat shows the pause for that member; owner items untouched', async () => {
  const t = await startAt('/chat/m1');
  assert.match(t.doc.getElementById('cf-pause').textContent, /Sam/);
  assert.ok(t.doc.documentElement.classList.contains('cf-ready'));
  assert.ok(hidden(t.doc, 'sb-m1'));
  assert.ok(!hidden(t.doc, 'sb-o1'));
  t.handle.stop();
});

test('existing member chats are hidden on first render', async () => {
  const t = await startAt('/new');
  assert.ok(hidden(t.doc, 'sb-m1'));
  assert.ok(hidden(t.doc, 'sb-m2'));
  t.handle.stop();
});

test('I have asked — open: no pause again after refresh or navigating back in this tab', async () => {
  const t = await startAt('/chat/m1');
  [...t.doc.querySelectorAll('#cf-pause button')].find((b) => b.textContent.startsWith("I've asked")).click();
  await tick(40);
  assert.equal(t.doc.getElementById('cf-pause'), null);
  await t.go('/new');
  await t.go('/chat/m1');
  assert.equal(t.doc.getElementById('cf-pause'), null);
  t.handle.stop();
});

test('Go back calls nav.back', async () => {
  const t = await startAt('/project/p2');
  [...t.doc.querySelectorAll('#cf-pause button')].find((b) => b.textContent === 'Go back').click();
  assert.equal(t.nav.backs, 1);
  assert.equal(t.doc.getElementById('cf-pause'), null);
  t.handle.stop();
});

test('an unknown chat in a member Project pauses naming that member', async () => {
  const t = await startAt('/chat/x2');
  await tick(10);
  assert.match(t.doc.getElementById('cf-pause').textContent, /These are Jo's chats\./);
  t.handle.stop();
});

test('an unknown owner chat is allowed and the check cover is removed', async () => {
  const t = await startAt('/chat/o9');
  await tick(10);
  assert.equal(t.doc.getElementById('cf-pause'), null);
  assert.ok(!t.doc.documentElement.classList.contains('cf-checking'));
  t.handle.stop();
});

test('a failed chat check fails open', async () => {
  const t = await startAt('/chat/zz', { getChatProject: async () => { throw new Error('500'); } });
  await tick(10);
  assert.equal(t.doc.getElementById('cf-pause'), null);
  assert.ok(!t.doc.documentElement.classList.contains('cf-checking'));
  t.handle.stop();
});

test('a failed chat-list load still reveals the page', async () => {
  const t = await startAt('/new', { listProjectChats: async () => { throw new Error('offline'); } });
  assert.ok(t.doc.documentElement.classList.contains('cf-ready'));
  t.handle.stop();
});

test('items rendered later are hidden too', async () => {
  const t = await startAt('/new');
  const li = t.doc.createElement('li');
  li.id = 'late';
  li.innerHTML = '<a href="/chat/m2">late</a>';
  t.doc.querySelector('[data-testid="sidebar-recents"] ul').append(li);
  await tick(40);
  assert.ok(hidden(t.doc, 'late'));
  t.handle.stop();
});

// ---- Final review fixes ----
test('review#4: a member chat that appears after load is covered at once, then hidden', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const t = await startAt('/new', { getChatProject: async (_o, id) => { await gate; return id === 'm5' ? 'p1' : null; } });
  try {
    t.doc.querySelector('[data-testid="sidebar-recents"] ul').insertAdjacentHTML('beforeend', '<li id="late-m5"><a href="/chat/m5">new member chat</a></li><li id="late-o5"><a href="/chat/o5">new owner chat</a></li>');
    await tick(40);
    assert.ok(t.doc.getElementById('late-m5').classList.contains('cf-pending'));
    release();
    await tick(40);
    assert.ok(t.doc.getElementById('late-m5').classList.contains('cf-hidden'));
    assert.ok(!t.doc.getElementById('late-o5').classList.contains('cf-pending'));
    assert.ok(!t.doc.getElementById('late-o5').classList.contains('cf-hidden'));
  } finally {
    t.handle.stop();
  }
});

test('review#4: recent chats are classified in one call at start', async () => {
  let single = 0;
  const t = await startAt('/new', {
    listRecentChats: async () => [{ uuid: 'o1', projectId: null }, { uuid: 'm7', projectId: 'p2' }],
    getChatProject: async () => { single++; return null; },
  });
  try {
    t.doc.querySelector('[data-testid="sidebar-recents"] ul').insertAdjacentHTML('beforeend', '<li id="late-m7"><a href="/chat/m7">x</a></li>');
    await tick(40);
    assert.ok(t.doc.getElementById('late-m7').classList.contains('cf-hidden'));
    assert.equal(single, 0);
  } finally {
    t.handle.stop();
  }
});

test('the pause shows an original peeking character, and owner rules are installed', async () => {
  const t = await startAt('/chat/m1');
  try {
    const p = t.doc.getElementById('cf-pause');
    assert.ok(p.querySelector('.cf-peek .cf-peeker'));
    assert.doesNotMatch(p.innerHTML, /spark|anthropic/i);
    assert.match(t.doc.getElementById('cf-rules').textContent, /\/chat\/m1/);
  } finally {
    t.handle.stop();
  }
});

test('the family data Project gets its own label', () => {
  const { doc } = makeDom(claudePage, 'https://claude.ai/projects');
  labelMemberProjects(doc, [...members, { projectId: 'p9', label: "Family Spaces data — don't chat here", tooltip: "Family Spaces data — don't chat here" }]);
  assert.equal(doc.querySelector('#card-p9 a .cf-badge').textContent, "Family Spaces data — don't chat here");
  assert.equal(doc.querySelector('#card-p9 a').title, "Family Spaces data — don't chat here");
});

test('with saved chat lists and a closed gate, start-up makes no list calls, but an unknown chat is still checked', async () => {
  const { createStore } = await import('../src/lib/storage.js');
  const { fakeArea } = await import('./helpers/fakes.js');
  const store = createStore(fakeArea());
  for (const m of members) await store.setChatIds(m.projectId, chatsByProject[m.projectId] ?? []);
  const calls = [];
  const api = ownerApi({
    listProjectChats: async (_o, pid) => (calls.push(['list', pid]), []),
    listRecentChats: async () => (calls.push(['recent']), []),
    getChatProject: async (_o, id) => (calls.push(['check', id]), id === 'm7' ? 'p1' : null),
  });
  const { win, doc } = makeDom(claudePage, 'https://claude.ai/new');
  const handle = await startOwner({ config: { role: 'owner', ownerName: 'Alex', members }, api, orgId: 'org1', win, doc, nav: { back() {} }, store, gate: { pass: async () => false }, pollMs: 10 });
  try {
    assert.ok(hidden(doc, 'sb-m1'), 'saved IDs hide known member chats at once');
    assert.deepEqual(calls.filter((c) => c[0] !== 'check'), []);
    doc.querySelector('[data-testid="sidebar-recents"] ul').insertAdjacentHTML('beforeend', '<li id="late-m7"><a href="/chat/m7">new</a></li>');
    await tick(40);
    assert.ok(doc.getElementById('late-m7').classList.contains('cf-hidden'));
  } finally {
    handle.stop();
  }
});

test('tab back into view refreshes chat lists only through the gate', async () => {
  let lists = 0;
  let open = false;
  const { win, doc } = makeDom(claudePage, 'https://claude.ai/new');
  const handle = await startOwner({ config: { role: 'owner', ownerName: 'Alex', members }, api: ownerApi({ listProjectChats: async () => (lists++, []) }), orgId: 'org1', win, doc, nav: { back() {} }, gate: { pass: async () => open }, pollMs: 10 });
  const before = lists;
  doc.dispatchEvent(new win.Event('visibilitychange'));
  await tick(20);
  assert.equal(lists, before, 'gate closed');
  open = true;
  win.dispatchEvent(new win.Event('focus'));
  await tick(20);
  assert.ok(lists > before, 'gate open');
  handle.stop();
});
