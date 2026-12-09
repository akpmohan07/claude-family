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
  const handle = await startMember({ config, getApi: async () => api, store, win, doc, nav, refreshMs: 1000, pollMs: 10, retryDelaysMs: [1, 1], ...extra });
  const go = async (p) => { win.history.pushState({}, '', p); win.dispatchEvent(new win.Event('cf:navigate')); await tick(15); };
  return { win, doc, replaced, handle, go, store };
}

test('only own Project and chats are allowed; everything else goes back to the Project', async () => {
  const t = await startAt('/project/p1');
  assert.deepEqual(t.replaced, []);
  await t.go('/chat/m1');
  assert.deepEqual(t.replaced, []);
  for (const p of ['/new', '/projects', '/project/p2', '/chat/x2', '/']) await t.go(p);
  assert.deepEqual(t.replaced, Array(5).fill('/project/p1'));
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

test('an account button shows the member and opens the settings page', async () => {
  let opened = 0;
  const t = await startAt('/project/p1', {}, { openSettings: () => opened++ });
  try {
    const chip = t.doc.getElementById('cf-account');
    assert.match(chip.textContent, /Sam/);
    assert.match(chip.textContent, /Member · Claude Family/);
    assert.equal(chip.querySelector('.cf-avatar').textContent, 'S');
    chip.click();
    assert.equal(opened, 1);
  } finally {
    t.handle.stop();
  }
});

test('when the owner ended Claude Family or removed them, the member sees it with a way to leave', async () => {
  for (const [status, text] of [
    ['ended', "Alex ended Claude Family. Your chats here are no longer hidden from Alex."],
    ['removed', "Alex removed you from Claude Family. Your chats here are no longer hidden from Alex."],
  ]) {
    let opened = 0;
    const t = await startAt('/project/p1', { getProject: async () => ({ prompt_template: `[Claude Family ${status}] note\n\n[Claude Family] private space` }) }, { openSettings: () => opened++ });
    try {
      const banner = t.doc.getElementById('cf-banner');
      assert.equal(banner.querySelector('span').textContent, text);
      banner.querySelector('button').click();
      assert.equal(opened, 1);
    } finally {
      t.handle.stop();
    }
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

test('the notice appears on the next refresh too', async () => {
  let text = '[Claude Family] private space';
  const t = await startAt('/project/p1', { getProject: async () => ({ prompt_template: text }) }, { refreshMs: 20 });
  try {
    assert.equal(t.doc.getElementById('cf-banner'), null);
    text = '[Claude Family ended] note';
    await tick(60);
    assert.match(t.doc.getElementById('cf-banner').textContent, /Alex ended Claude Family/);
  } finally {
    t.handle.stop();
  }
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
