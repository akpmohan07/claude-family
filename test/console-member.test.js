import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderConsole } from '../src/ui/console/index.js';
import { createStore } from '../src/lib/storage.js';
import { newFamily, addMember, shareProject, grantAccess, setAccessStatus } from '../src/lib/family.js';
import { fakeArea } from './helpers/fakes.js';
import { makeDom, tick } from './helpers/dom.js';

const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
const P2 = '1c0f3d52-6e8b-4a4f-8b32-7d9e3f5a8b21';
let n = 0;
const ctx = { now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-${(++n).toString(16).padStart(8, '0')}` };

function family() {
  let d = newFamily('Alex', ctx);
  const s = addMember(d, 'Sam', ctx);
  const j = addMember(s.doc, 'Jo', ctx);
  d = shareProject(shareProject(j.doc, { projectId: P1, name: "Sam's space" }, ctx), { projectId: P2, name: 'Family trip' }, ctx);
  d = grantAccess(grantAccess(grantAccess(d, s.memberId, P1, ctx), s.memberId, P2, ctx), j.memberId, P2, ctx);
  d = setAccessStatus(d, s.memberId, P2, 'deactivated', ctx);
  return { doc: d, sam: s.memberId };
}

async function setup() {
  const { doc: famDoc, sam } = family();
  const { doc } = makeDom();
  const box = doc.createElement('main');
  doc.body.append(box);
  const store = createStore(fakeArea());
  await store.save({ role: 'member', ownerName: 'Alex', memberName: 'Sam', familyId: 'fam1', memberId: sam, browserId: 'b', agreedAt: 't' });
  await store.setFamily(famDoc);
  const log = [];
  await renderConsole(box, {
    store,
    callClaude: async (type) => (type === 'cf:readFamily' ? famDoc : null),
    requestSignOut: async () => log.push(['signOut', (await store.load()) !== null]),
    openWelcome: () => log.push(['welcome']),
    openClaude: (path) => log.push(['open', path]),
  });
  await tick(10);
  const find = (text, scope = doc.body) => [...scope.querySelectorAll('button, a')].find((x) => x.textContent.trim() === text);
  const click = async (text, scope = doc.body) => {
    const b = find(text, scope);
    assert.ok(b, `no button "${text}"`);
    b.click();
    await tick(10);
  };
  const confirmWith = async (action) => {
    const d = doc.querySelector('.cf-confirm');
    const tickBox = d.querySelector('input[type="checkbox"]');
    tickBox.checked = true;
    tickBox.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    await click(action, d);
  };
  return { doc, box, store, log, click, find, confirmWith };
}

test('lists open and paused Projects', async () => {
  const t = await setup();
  const rows = [...t.box.querySelectorAll('.cf-card-row')];
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /Sam's space/);
  await t.click('Open in Claude', rows[0]);
  assert.deepEqual(t.log, [['open', `/project/${P1}`]]);
  assert.match(rows[1].textContent, /Family trip.*Paused/);
  assert.equal(t.find('Open in Claude', rows[1]), undefined);
});

test('activity shows only their events in member wording', async () => {
  const t = await setup();
  await t.click('Activity');
  const items = [...t.box.querySelectorAll('.cf-log li')].map((li) => li.querySelector('span').textContent);
  assert.deepEqual(items, ['The Owner paused your access to Family trip', 'You were given Family trip', "You were given Sam's space", 'You joined the family']);
});

test('Leave member mode: double check, sign-out while configured, then cleared', async () => {
  const t = await setup();
  await t.click('Settings');
  await t.click('Leave member mode');
  assert.match(t.doc.querySelector('.cf-confirm').textContent, /I've told Alex/);
  await t.confirmWith('Leave member mode');
  assert.deepEqual(t.log, [['signOut', true]]);
  assert.equal(await t.store.load(), null);
  assert.match(t.box.textContent, /Not set up on this browser yet/);
});

test('Member Replay opens the explainer full screen', async () => {
  const t = await setup();
  await t.click('Settings');
  await t.click('Replay');
  assert.ok(t.doc.querySelector('.cf-overlay .cf-agreement'));
});
