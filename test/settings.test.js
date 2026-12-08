import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderSettings } from '../src/ui/settings.js';
import { createStore } from '../src/lib/storage.js';
import { decodeInvite } from '../src/lib/invite.js';
import { RelayError } from '../src/lib/relay.js';
import { fakeArea } from './helpers/fakes.js';
import { makeDom, tick } from './helpers/dom.js';

const owner = { role: 'owner', ownerName: 'Alex', members: [{ name: 'Sam', projectId: 'p1' }, { name: 'Jo', projectId: 'p2' }], browserId: 'b', agreedAt: 't' };
const member = { role: 'member', ownerName: 'Alex', memberName: 'Sam', memberProjectId: 'p1', browserId: 'b', agreedAt: 't' };

async function setup(cfg, { status = {}, failMark = null } = {}) {
  const { doc } = makeDom();
  const box = doc.createElement('main');
  doc.body.append(box);
  const store = createStore(fakeArea(cfg ?? {}));
  if (cfg) await store.save(cfg);
  const log = [];
  await renderSettings(box, {
    store,
    callClaude: async (type, payload = {}) => {
      if (type === 'cf:listProjects') return [{ uuid: 'p1', name: 'Sam Professional Development' }, { uuid: 'p2', name: "Jo's space" }];
      if (type === 'cf:spaceStatus') return status[payload.projectId] ?? 'active';
      if (type === 'cf:markSpace') {
        if (failMark) throw failMark;
        log.push(['mark', payload.projectId, payload.status, payload.note]);
      }
      return null;
    },
    requestSignOut: async () => { log.push(['signOut', await store.load() !== null]); },
    openWelcome: () => log.push(['welcome']),
    openLogoutAll: () => log.push(['logoutAll']),
  });
  await tick(5);
  const find = (text, scope = doc.body) => [...scope.querySelectorAll('button')].find((x) => x.textContent === text);
  const click = async (text, scope = doc.body) => {
    const b = find(text, scope);
    assert.ok(b, `no button "${text}"`);
    b.click();
    await tick(8);
  };
  const dialog = () => doc.querySelector('.cf-confirm');
  // The double check: tick "I've told …", then press the action inside the dialog.
  const confirmWith = async (action) => {
    const d = dialog();
    assert.ok(d, 'no confirm dialog');
    assert.equal(find(action, d).disabled, true, 'action must wait for the tick');
    const box2 = d.querySelector('input[type="checkbox"]');
    box2.checked = true;
    box2.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    await click(action, d);
  };
  return { doc, box, store, log, click, find, dialog, confirmWith };
}

test('owner sees every member with their Project', async () => {
  const t = await setup(owner);
  const rows = [...t.box.querySelectorAll('.cf-member-row')];
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /Sam/);
  assert.match(rows[0].textContent, /Sam Professional Development/);
  assert.match(rows[1].textContent, /Jo/);
});

test('Show invite code shows that member\'s code and turns into Hide code', async () => {
  const t = await setup(owner);
  const row = t.box.querySelectorAll('.cf-member-row')[1];
  await t.click('Show invite code', row);
  assert.deepEqual(decodeInvite(row.querySelector('.cf-code').textContent), { v: 1, ownerName: 'Alex', memberName: 'Jo', projectId: 'p2' });
  assert.equal(t.find('Show invite code', row), undefined);
  await t.click('Hide code', row);
  assert.equal(row.querySelector('.cf-code'), null);
  assert.ok(t.find('Show invite code', row));
});

test('Remove: Cancel changes nothing', async () => {
  const t = await setup(owner);
  await t.click('Remove', t.box.querySelectorAll('.cf-member-row')[0]);
  await t.click('Cancel', t.dialog());
  assert.equal(t.dialog(), null);
  assert.deepEqual(t.log, []);
  assert.equal((await t.store.load()).members.length, 2);
});

test('Leave owner role with no members just clears (nothing to sign out)', async () => {
  const t = await setup({ ...owner, members: [] });
  await t.click('Leave owner role');
  await t.confirmWith('Leave owner role');
  assert.deepEqual(t.log, []);
  assert.equal(await t.store.load(), null);
});

test('no setup links to the welcome page', async () => {
  const t = await setup(null);
  await t.click('Start setup');
  assert.deepEqual(t.log, [['welcome']]);
});

test('Remove: double check, then removes only that member', async () => {
  const t = await setup(owner);
  await t.click('Remove', t.box.querySelectorAll('.cf-member-row')[0]);
  await t.confirmWith('Remove');
  assert.deepEqual((await t.store.load()).members, [{ name: 'Jo', projectId: 'p2' }]);
});

test('member Leave: double check, signs out while still configured, then clears', async () => {
  const t = await setup(member);
  await t.click('Leave member mode');
  await t.confirmWith('Leave member mode');
  assert.deepEqual(t.log, [['signOut', true]]);
  assert.equal(await t.store.load(), null);
});
