import { test } from 'vitest';
import assert from 'node:assert/strict';
import { startMember } from '../src/page/member.js';
import { createStore } from '../src/lib/storage.js';
import { fakeArea } from './helpers/fakes.js';
import { makeDom, tick } from './helpers/dom.js';
import { claudePage } from './helpers/fixtures.js';

const config = { role: 'member', ownerName: 'Alex', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b', agreedAt: 't' };
const chats = [
  { uuid: 'm1', name: 'Older chat', updated_at: '2026-11-16T10:00:00Z' },
  { uuid: 'm3', name: 'Newest chat', updated_at: '2026-12-07T10:00:00Z' },
];
const notFound = () => Object.assign(new Error('404'), { status: 404 });

function memberApi(over = {}) {
  return {
    isSignedIn: async () => true,
    getOrgId: async () => 'org1',
    listProjectChats: async () => chats,
    getChatProject: async (_o, id) => ({ m9: 'p1', x2: 'p2' })[id] ?? null,
    getProject: async () => ({ prompt_template: '[Claude Family] private space' }),
    ...over,
  };
}

async function startAt(path, over = {}, extra = {}) {
  const { win, doc } = makeDom(claudePage, 'https://claude.ai' + path);
  const replaced = [];
  const nav = { replace: (p) => replaced.push(p), back() {} };
  const store = createStore(fakeArea(config));
  const api = memberApi(over);
  const handle = await startMember({ config, getApi: async () => api, store, win, doc, nav, pollMs: 10, retryDelaysMs: [1, 1], ...extra });
  const go = async (p) => { win.history.pushState({}, '', p); win.dispatchEvent(new win.Event('cf:navigate')); await tick(15); };
  return { win, doc, replaced, handle, go, store };
}

test('only own Project and chats are allowed; everything else goes back to the Project', async () => {
  const t = await startAt('/project/p1');
  assert.deepEqual(t.replaced, []);
  await t.go('/chat/m1');
  assert.deepEqual(t.replaced, []);
  for (const p of ['/new', '/project/p2', '/chat/x2', '/']) await t.go(p);
  assert.deepEqual(t.replaced, Array(4).fill('/project/p1'));
  await t.go('/projects');
  assert.equal(t.replaced.length, 4, 'the Projects list is allowed');
  t.handle.stop();
});

test('claude.ai\'s own sidebar shows only their Project and its chats', async () => {
  const t = await startAt('/project/p1');
  try {
    const hid = (id) => t.doc.getElementById(id).classList.contains('cf-hidden');
    assert.ok(t.doc.documentElement.classList.contains('cf-member'));
    assert.ok(t.doc.documentElement.classList.contains('cf-ready'));
    assert.ok(!hid('sb-p1'));
    assert.ok(!hid('sb-m1'));
    for (const id of ['sb-p2', 'sb-p9', 'sb-m2', 'sb-o1']) assert.ok(hid(id), id);
    assert.ok(t.doc.querySelector('[data-testid="sidebar"] a[href="/new"]').classList.contains('cf-hidden'));
    assert.ok(t.doc.querySelector('[data-testid="user-menu-button"]').classList.contains('cf-hidden'));
    assert.equal(t.doc.getElementById('cf-sidebar'), null);
  } finally {
    t.handle.stop();
  }
});

test('a just-created chat that 404s once is allowed after a retry and cached', async () => {
  let calls = 0;
  const t = await startAt('/project/p1', {
    getChatProject: async () => { if (++calls === 1) throw notFound(); return 'p1'; },
  });
  await t.go('/chat/new1');
  await tick(10);
  assert.deepEqual(t.replaced, []);
  await t.go('/project/p1');
  await t.go('/chat/new1');
  assert.equal(calls, 2);
  t.handle.stop();
});

test('persistent errors send the member back to their Project (fail closed)', async () => {
  const t = await startAt('/project/p1', { getChatProject: async () => { throw new Error('500'); } });
  await t.go('/chat/zz');
  await tick(10);
  assert.deepEqual(t.replaced, ['/project/p1']);
  t.handle.stop();
});

test('on sign-in pages while signed out nothing redirects and no failure text shows', async () => {
  for (const path of ['/login', '/magic-link']) {
    const t = await startAt(path, { isSignedIn: async () => false, getOrgId: async () => { throw new Error('403'); } });
    assert.deepEqual(t.replaced, []);
    assert.ok(t.doc.documentElement.classList.contains('cf-ready'));
    assert.doesNotMatch(t.doc.body.textContent, /couldn't load/);
    t.handle.stop();
  }
});

test('start-up failure shows the reload message and keeps the page hidden', async () => {
  const t = await startAt('/project/p1', { getOrgId: async () => { throw new Error('offline'); } });
  assert.match(t.doc.getElementById('cf-banner').textContent, /Claude Family couldn't load\. Reload the page\./);
  assert.ok(!t.doc.documentElement.classList.contains('cf-ready'));
  t.handle.stop();
});



test('the memory switch is locked when its dialog opens in the member view', async () => {
  const t = await startAt('/project/p1');
  t.doc.body.insertAdjacentHTML('beforeend', '<div role="dialog"><div role="group" aria-labelledby="lb"><span id="lb">Use account memory</span><span role="switch" id="sw" aria-labelledby="lb" aria-checked="false"></span></div></div>');
  try {
    await tick(40);
    assert.equal(t.doc.getElementById('sw').getAttribute('aria-disabled'), 'true');
    assert.match(t.doc.body.textContent, /Only Alex can change this\./);
  } finally {
    t.handle.stop();
  }
});

// ---- Final review fixes ----
test('review#1: after an in-page sign-in the page reloads so the member view starts', async () => {
  const { win, doc } = makeDom(claudePage, 'https://claude.ai/login');
  let reloads = 0;
  const nav = { replace() {}, back() {}, reload: () => reloads++ };
  const store = createStore(fakeArea(config));
  const api = memberApi({ isSignedIn: async () => false });
  const handle = await startMember({ config, getApi: async () => api, store, win, doc, nav, pollMs: 10 });
  try {
    win.history.pushState({}, '', '/magic-link');
    win.dispatchEvent(new win.Event('cf:navigate'));
    await tick(15);
    assert.equal(reloads, 0);
    win.history.pushState({}, '', '/new');
    win.dispatchEvent(new win.Event('cf:navigate'));
    await tick(15);
    assert.equal(reloads, 1);
  } finally {
    handle.stop();
  }
});

test('review#3: a redirect keeps the page covered while it leaves', async () => {
  const t = await startAt('/project/p1');
  try {
    await t.go('/recents');
    assert.deepEqual(t.replaced, ['/project/p1']);
    assert.ok(t.doc.documentElement.classList.contains('cf-checking'));
  } finally {
    t.handle.stop();
  }
});

test('review#5: other people\'s chats and Projects are hidden in dialogs and search', async () => {
  const t = await startAt('/project/p1');
  try {
    t.doc.body.insertAdjacentHTML('beforeend', '<div role="dialog"><ul><li id="r-o1"><a href="/chat/o1">Greeting</a></li><li id="r-m1"><a href="/chat/m1">Mine</a></li><li id="r-p2"><a href="/project/p2">Jo</a></li></ul></div>');
    await tick(40);
    const hid = (id) => t.doc.getElementById(id).classList.contains('cf-hidden');
    assert.ok(hid('r-o1'));
    assert.ok(hid('r-p2'));
    assert.ok(!hid('r-m1'));
  } finally {
    t.handle.stop();
  }
});

test('member sidebar keeps the collapse button and hides placeholders and stray labels', async () => {
  const t = await startAt('/project/p1');
  try {
    const sb = t.doc.querySelector('[data-testid="sidebar"]');
    sb.insertAdjacentHTML('beforeend', '<button aria-label="Hide sidebar" id="collapse"></button><div><div id="drop">Drag chats or docs here</div></div><div><span id="stray">1</span></div>');
    await tick(40);
    assert.ok(!t.doc.getElementById('collapse').classList.contains('cf-hidden'));
    assert.ok(t.doc.getElementById('drop').classList.contains('cf-hidden'));
    assert.ok(t.doc.getElementById('stray').classList.contains('cf-hidden'));
    assert.ok(!t.doc.querySelector('#sb-p1 a').classList.contains('cf-hidden'));
    assert.ok(t.doc.getElementById('cf-rules'));
  } finally {
    t.handle.stop();
  }
});

test('chat menu: Remove from project and Move to section are hidden; Pin stays', async () => {
  const t = await startAt('/chat/m1');
  try {
    t.doc.body.insertAdjacentHTML('beforeend', '<div role="menu"><div role="menuitem" id="i-move">Move to section</div><div role="menuitem" id="i-remove">Remove from project</div><div role="menuitem" id="i-pin">PinP</div></div>');
    await tick(40);
    assert.ok(t.doc.getElementById('i-move').classList.contains('cf-hidden'));
    assert.ok(t.doc.getElementById('i-remove').classList.contains('cf-hidden'));
    assert.ok(!t.doc.getElementById('i-pin').classList.contains('cf-hidden'));
  } finally {
    t.handle.stop();
  }
});

test('a hidden menu item stays hidden when claude.ai rewrites its classes', async () => {
  const t = await startAt('/chat/m1');
  try {
    t.doc.body.insertAdjacentHTML('beforeend', '<div role="menu"><div role="menuitem" id="i-move2">Move to section</div></div>');
    await tick(40);
    const item = t.doc.getElementById('i-move2');
    item.className = 'highlighted';
    assert.equal(item.style.getPropertyValue('display'), 'none');
  } finally {
    t.handle.stop();
  }
});

test('the account button opens a menu with Settings and Leave member mode', async () => {
  const opened = [];
  const t = await startAt('/project/p1', {}, { openSettings: (section) => opened.push(section ?? null) });
  try {
    const chip = t.doc.getElementById('cf-account');
    assert.match(chip.textContent, /Sam/);
    assert.match(chip.textContent, /Member · Claude Family/);
    assert.equal(chip.querySelector('.cf-avatar').textContent, 'S');
    chip.click();
    const items = [...t.doc.querySelectorAll('#cf-account-menu button')];
    assert.deepEqual(items.map((b) => b.textContent), ['Sync now', 'Settings', 'Leave member mode']);
    items[2].click();
    assert.deepEqual(opened, ['settings']);
    chip.click();
    t.doc.querySelectorAll('#cf-account-menu button')[1].click();
    assert.deepEqual(opened, ['settings', null]);
  } finally {
    t.handle.stop();
  }
});

test('an active space shows no notice; a failed status check does not stop the view', async () => {
  const t = await startAt('/project/p1');
  assert.equal(t.doc.getElementById('cf-banner'), null);
  t.handle.stop();
  const t2 = await startAt('/project/p1', { getProject: async () => { throw new Error('offline'); } });
  assert.ok(t2.doc.documentElement.classList.contains('cf-ready'));
  assert.equal(t2.doc.getElementById('cf-banner'), null);
  t2.handle.stop();
});

test('signed out on a sign-in page: says who to ask, with a way to leave', async () => {
  let opened = 0;
  const t = await startAt('/login', { isSignedIn: async () => false }, { openSettings: () => opened++ });
  const banner = t.doc.getElementById('cf-banner');
  assert.equal(banner.querySelector('span').textContent, 'Signed out. Ask Alex to type the sign-in code, or leave member mode.');
  banner.querySelector('button').click();
  assert.equal(opened, 1);
  t.handle.stop();
});

// ---------- family data (owner.json) ----------
import { newFamily, addMember, shareProject, grantAccess, setAccessStatus, setMemberStatus, endFamily, resolveLegacyMember } from '../src/lib/family.js';
import { FAMILY_FILE, FAMILY_PROJECT_NAME } from '../src/lib/family-store.js';

let ids = 0;
const fctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-${(++ids).toString(16).padStart(8, '0')}` };
function familyWith(...projects) {
  let d = newFamily('Alex', fctx);
  const r = addMember(d, 'Sam', fctx);
  d = r.doc;
  for (const pid of projects) d = grantAccess(shareProject(d, { projectId: pid, name: pid }, fctx), r.memberId, pid, fctx);
  return { doc: d, sam: r.memberId };
}
const v2 = (memberId) => ({ role: 'member', ownerName: 'Alex', memberName: 'Sam', familyId: 'fam1', memberId, browserId: 'b', agreedAt: 't' });
const twoProjects = { listProjectChats: async (_o, pid) => (pid === 'p1' ? chats : [{ uuid: 'x2' }]) };

test('two allowed Projects: both and their chats reachable, others redirect to the first', async () => {
  const { doc, sam } = familyWith('p1', 'p2');
  const t = await startAt('/project/p2', twoProjects, { config: v2(sam), family: doc });
  try {
    for (const p of ['/project/p1', '/chat/m1', '/chat/x2', '/project/p2']) await t.go(p);
    assert.deepEqual(t.replaced, []);
    await t.go('/projects');
    assert.deepEqual(t.replaced, [], 'the Projects list is where they choose');
    await t.go('/project/p9');
    assert.deepEqual(t.replaced, ['/projects'], 'with several Projects, home is the list');
  } finally {
    t.handle.stop();
  }
});

test('paused or removed member: every page shows the paused cover with Leave member mode', async () => {
  const { doc, sam } = familyWith('p1');
  for (const [d, id] of [[setMemberStatus(doc, sam, 'deactivated', fctx), sam], [doc, 'm-0000ffff']]) {
    let opened = 0;
    const t = await startAt('/project/p1', {}, { config: v2(id), family: d, openSettings: () => opened++ });
    const cover = t.doc.getElementById('cf-blocked');
    assert.match(cover.textContent, /The Owner has paused your access\. Ask the Owner\./);
    cover.querySelector('button').click();
    assert.equal(opened, 1);
    t.handle.stop();
  }
});

test('ended family shows the ended cover', async () => {
  const { doc, sam } = familyWith('p1');
  const t = await startAt('/project/p1', {}, { config: v2(sam), family: endFamily(doc, fctx) });
  assert.match(t.doc.getElementById('cf-blocked').textContent, /The Owner ended Claude Family\./);
  t.handle.stop();
});

test('never read a valid owner.json: page stays covered (fail closed)', async () => {
  const t = await startAt('/project/p1', {}, { config: v2('m-00000001'), family: null });
  assert.ok(!t.doc.documentElement.classList.contains('cf-ready'));
  assert.match(t.doc.getElementById('cf-banner').textContent, /couldn't load/);
  t.handle.stop();
});

test('on a chat whose access was just deactivated, a refresh lands on the remaining Project, and on the paused cover when none remain (no redirect loop)', async () => {
  const { doc, sam } = familyWith('p1', 'p2');
  const left = setAccessStatus(doc, sam, 'p2', 'deactivated', fctx);
  const t = await startAt('/chat/x2', twoProjects, { config: v2(sam), family: left });
  await tick(30);
  assert.deepEqual(t.replaced, ['/project/p1']);
  t.handle.stop();
  const none = setAccessStatus(left, sam, 'p1', 'deactivated', fctx);
  const t2 = await startAt('/chat/x2', twoProjects, { config: v2(sam), family: none });
  await tick(30);
  assert.deepEqual(t2.replaced, []);
  assert.ok(t2.doc.getElementById('cf-blocked'));
  t2.handle.stop();
});

const legacyApi = (doc) => ({
  listProjects: async () => [{ uuid: 'fam1', name: FAMILY_PROJECT_NAME }],
  listDocs: async () => [{ uuid: 'd', file_name: FAMILY_FILE, content: JSON.stringify(doc), created_at: '2026-12-08T10:00:00Z' }],
});

test('legacy member resolves by Project and name and saves familyId and memberId', async () => {
  const { doc, sam } = familyWith('0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10');
  const legacy = { ...config, memberProjectId: '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10' };
  const t = await startAt('/project/p1', legacyApi(doc), { config: legacy });
  const saved = await t.store.load();
  assert.equal(saved.familyId, 'fam1');
  assert.equal(saved.memberId, sam);
  t.handle.stop();
});

test('legacy name match ignores case and spaces when two members share the Project', () => {
  const P = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
  let d = newFamily('Alex', fctx);
  const a = addMember(d, 'Sam', fctx);
  const b = addMember(a.doc, 'Jo', fctx);
  d = shareProject(b.doc, { projectId: P, name: 'Trip' }, fctx);
  d = grantAccess(grantAccess(d, a.memberId, P, fctx), b.memberId, P, fctx);
  assert.equal(resolveLegacyMember(d, { projectId: P, memberName: ' jo ' }), b.memberId);
  assert.equal(resolveLegacyMember(d, { projectId: P, memberName: 'Riya' }), null);
  assert.equal(resolveLegacyMember(d, { projectId: 'other', memberName: 'Sam' }), null);
  const solo = grantAccess(shareProject(d, { projectId: 'p2', name: 'Solo' }, fctx), b.memberId, 'p2', fctx);
  assert.equal(resolveLegacyMember(solo, { projectId: 'p2', memberName: 'Sam' }), null, 'a single access-holder must still match by name');
});

test('v1 member not found in an existing family sees the paused cover, not their old Project', async () => {
  const { doc } = familyWith('0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10');
  const legacy = { ...config, memberName: 'Riya', memberProjectId: '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10' };
  const t = await startAt('/project/p1', legacyApi(doc), { config: legacy });
  assert.ok(t.doc.getElementById('cf-blocked'));
  assert.deepEqual(t.replaced, []);
  t.handle.stop();
});

test('instructions dialog: the block shows read-only above the box, the box holds only their text, and saving restores the block', async () => {
  const { spaceInstructions, familyRules } = await import('../src/lib/copy.js');
  const writes = [];
  let prompt = `${spaceInstructions()}\n\nMy notes`;
  const t = await startAt('/project/p1', {
    getProject: async () => ({ prompt_template: prompt }),
    setProjectInstructions: async (_o, pid, text) => { writes.push(pid); prompt = text; },
  }, { ensureDelayMs: 1 });
  try {
    let typed = null;
    t.doc.body.insertAdjacentHTML('beforeend', '<div role="dialog" id="ins"><h2>Set project instructions</h2><textarea id="ta"></textarea><button id="save">Save instructions</button></div>');
    const ta = t.doc.getElementById('ta');
    ta.value = prompt;
    ta.addEventListener('input', () => { typed = ta.value; }); // claude.ai's own handler sees the change
    await tick(20);
    const lock = t.doc.querySelector('#ins .cf-instructions-lock');
    assert.ok(lock, 'read-only panel');
    assert.equal(lock.compareDocumentPosition(ta) & t.win.Node.DOCUMENT_POSITION_FOLLOWING, t.win.Node.DOCUMENT_POSITION_FOLLOWING, 'panel sits above the box');
    assert.match(lock.textContent, /Added by Claude Family/);
    assert.ok(lock.textContent.includes(familyRules()));
    assert.equal(ta.value, 'My notes');
    assert.equal(typed, 'My notes');
    prompt = 'My notes'; // what claude.ai saves: only the box
    t.doc.getElementById('save').click();
    await tick(30);
    assert.deepEqual(writes, ['p1']);
    assert.equal(prompt, `${spaceInstructions()}\n\nMy notes`);
  } finally {
    t.handle.stop();
  }
});

test('the New project button and project pins are hidden for members', async () => {
  const t = await startAt('/projects');
  try {
    t.doc.body.insertAdjacentHTML('beforeend', '<button id="np">New project</button>');
    await tick(20);
    assert.ok(t.doc.getElementById('np').classList.contains('cf-hidden'));
    assert.match(t.doc.getElementById('cf-rules').textContent, /button\[aria-label\^="Pin project"\]/);
  } finally {
    t.handle.stop();
  }
});

test('Sync now skips the gate: family data and chat lists are read at once', async () => {
  let synced = 0;
  let lists = 0;
  const t = await startAt('/project/p1', { listProjectChats: async () => (lists++, chats) }, { gate: { pass: async () => false }, onSync: async () => { synced++; } });
  try {
    const before = lists;
    t.doc.getElementById('cf-account').click();
    t.doc.querySelector('#cf-account-menu button').click();
    await tick(20);
    assert.equal(synced, 1);
    assert.ok(lists > before);
    assert.match(t.doc.querySelector('#cf-account-menu button').textContent, /Synced/);
    assert.equal(t.doc.querySelector('.cf-toast').textContent, "You're up to date.");
  } finally {
    t.handle.stop();
  }
});

test('the read-only panel and the restore use the Owner\'s custom rules', async () => {
  const { setFamilyRules } = await import('../src/lib/family.js');
  const { doc, sam } = familyWith('p1');
  const custom = setFamilyRules(doc, 'Be kind.', fctx);
  let prompt = 'My notes';
  const t = await startAt('/project/p1', {
    getProject: async () => ({ prompt_template: prompt }),
    setProjectInstructions: async (_o, _p, text) => { prompt = text; },
  }, { config: v2(sam), family: custom, ensureDelayMs: 1 });
  try {
    t.doc.body.insertAdjacentHTML('beforeend', '<div role="dialog" id="ins"><h2>Set project instructions</h2><textarea id="ta"></textarea><button id="save">Save instructions</button></div>');
    await tick(20);
    assert.match(t.doc.querySelector('.cf-instructions-lock').textContent, /Be kind\./);
    t.doc.getElementById('save').click();
    await tick(30);
    assert.equal(prompt, '<claude-family-instruction>\nBe kind.\n</claude-family-instruction>\n\nMy notes');
  } finally {
    t.handle.stop();
  }
});

test('Sync now is disabled while it runs, so extra clicks do nothing', async () => {
  let release;
  let synced = 0;
  const t = await startAt('/project/p1', {}, { onSync: () => { synced++; return new Promise((r) => (release = r)); } });
  try {
    t.doc.getElementById('cf-account').click();
    const sync = t.doc.querySelector('#cf-account-menu button');
    sync.click();
    await tick(1);
    assert.equal(sync.disabled, true);
    assert.ok(sync.classList.contains('cf-busy'));
    sync.click();
    assert.equal(synced, 1);
    release();
    await tick(10);
    assert.equal(sync.disabled, false);
  } finally {
    t.handle.stop();
  }
});
