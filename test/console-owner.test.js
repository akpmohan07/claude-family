import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderConsole } from '../src/ui/console/index.js';
import { createFamilyService } from '../src/ui/console/family-service.js';
import { createStore } from '../src/lib/storage.js';
import { decodeInvite } from '../src/lib/invite.js';
import { newFamily, addMember, shareProject, grantAccess } from '../src/lib/family.js';
import { fakeArea } from './helpers/fakes.js';
import { makeDom, tick } from './helpers/dom.js';

const P1 = '0b9e2c41-5d7a-4f3e-9a21-6c8d2e4f7a10';
const P2 = '1c0f3d52-6e8b-4a4f-8b32-7d9e3f5a8b21';
const P3 = '2d1a4e63-7f9c-4b5a-9c43-8e0f4a6b9c32';

function makeCtx() {
  let n = 0;
  return () => ({ now: '2026-12-08T10:00:00.000Z', newId: (p) => `${p}-${(++n).toString(16).padStart(8, '0')}` });
}

function seed(ctx) {
  let d = newFamily('Alex', ctx());
  const s = addMember(d, 'Sam', ctx());
  const j = addMember(s.doc, 'Jo', ctx());
  d = shareProject(j.doc, { projectId: P1, name: 'Family trip' }, ctx());
  d = shareProject(d, { projectId: P2, name: "Sam's space" }, ctx());
  d = grantAccess(grantAccess(grantAccess(d, s.memberId, P1, ctx()), j.memberId, P1, ctx()), s.memberId, P2, ctx());
  return { doc: d, sam: s.memberId, jo: j.memberId };
}

// In-memory claude.ai seen through the relay.
function fakeClaude({ doc = null, projects = [], gone = new Set(), findFamily = null } = {}) {
  const families = new Map(doc ? [['fam1', structuredClone(doc)]] : []);
  const log = [];
  let created = 0;
  const call = async (type, p = {}) => {
    log.push(type);
    switch (type) {
      case 'cf:readFamily':
        if (gone.has(p.familyId)) throw Object.assign(new Error('404 GET docs'), { status: 404 });
        return structuredClone(families.get(p.familyId) ?? null);
      case 'cf:findFamily': return findFamily;
      case 'cf:writeFamily': families.set(p.familyId, structuredClone(p.doc)); return null;
      case 'cf:createFamily': return `famNew${++created}`;
      case 'cf:listProjects': return projects;
      case 'cf:protectSpace': fake.lastProtect = p; return null;
      case 'cf:createProject': return { uuid: P3, name: p.name };
      default: throw new Error(`unexpected ${type}`);
    }
  };
  const fake = { call, families, log };
  return fake;
}

const ownerCfg = { role: 'owner', ownerName: 'Alex', familyId: 'fam1', browserId: 'b', agreedAt: 't' };

async function setup({ cfg = ownerCfg, cached, claude, ctx = makeCtx() } = {}) {
  const { doc } = makeDom();
  const box = doc.createElement('main');
  doc.body.append(box);
  const seeded = seed(ctx);
  const area = fakeArea();
  const store = createStore(area);
  if (cfg) await store.save(cfg);
  if (cached !== null) await store.setFamily(cached ?? seeded.doc);
  const fake = claude ?? fakeClaude({ doc: seeded.doc, projects: [{ uuid: P1, name: 'Family trip' }, { uuid: P2, name: "Sam's space" }, { uuid: P3, name: 'Recipes' }, { uuid: 'fam1', name: 'Claude Family' }] });
  const log = [];
  await renderConsole(box, {
    store,
    callClaude: fake.call,
    requestSignOut: async () => log.push('signOut'),
    openWelcome: () => log.push('welcome'),
    openLogoutAll: () => log.push('logoutAll'),
    ctx,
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
    assert.ok(d, 'no confirm dialog');
    const tickBox = d.querySelector('input[type="checkbox"]');
    tickBox.checked = true;
    tickBox.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
    await click(action, d);
  };
  const row = (name) => [...box.querySelectorAll('tr')].find((r) => r.querySelector('td')?.textContent.trim() === name);
  const saved = () => fake.families.get('fam1');
  const open = async (name) => click(name, box.querySelector('.cf-table'));
  const tab = async (name) => click(name, box.querySelector('.cf-tabs'));
  return { doc, box, store, fake, log, find, click, confirmWith, row, saved, open, tab, sam: seeded.sam, jo: seeded.jo };
}

test('family-service apply re-reads before writing', async () => {
  const ctx = makeCtx();
  const { doc } = seed(ctx);
  const fake = fakeClaude({ doc });
  const store = createStore(fakeArea());
  const svc = createFamilyService({ callClaude: fake.call, store, familyId: 'fam1', ctx });
  await svc.load();
  const changedElsewhere = addMember(fake.families.get('fam1'), 'Riya', ctx()).doc;
  fake.families.set('fam1', changedElsewhere);
  const next = await svc.apply((d, c) => addMember(d, 'Kai', c).doc);
  assert.deepEqual(next.members.map((m) => m.name), ['Sam', 'Jo', 'Riya', 'Kai']);
  assert.deepEqual((await store.getFamily()).members.length, 4);
});

test('restore recreates the data Project and writes the cached doc', async () => {
  const t = await setup({ claude: fakeClaude({ projects: [] }) });
  assert.match(t.box.textContent, /Family data is missing/);
  await t.click('Restore from this browser');
  assert.equal((await t.store.load()).familyId, 'famNew1');
  assert.equal(t.fake.families.get('famNew1').members.length, 2);
  assert.match(t.box.textContent, /Overview/);
});

test('Overview shows counts and latest events', async () => {
  const t = await setup();
  const cards = [...t.box.querySelectorAll('.cf-stat')].map((c) => c.textContent);
  assert.deepEqual(cards, ['2Active members', '0Deactivated', '2Shared projects', '8Events this week']);
  assert.equal(t.box.querySelectorAll('.cf-log li').length, 5);
  assert.match(t.box.querySelector('.cf-log li').textContent, /Sam can open Sam's space/);
});

test('Members: Deactivate asks first, then shows Reactivate and Delete; Delete removes them', async () => {
  const t = await setup();
  await t.click('Members');
  assert.equal(t.find('Deactivate', t.row('Jo')), undefined, 'the list shows data only');
  await t.open('Jo');
  assert.match(t.box.querySelector('h1').textContent, /Jo/);
  await t.click('Deactivate');
  assert.match(t.doc.querySelector('.cf-confirm').textContent, /Deactivate Jo\?/);
  await t.confirmWith('Deactivate');
  assert.equal(t.saved().members.find((m) => m.name === 'Jo').status, 'deactivated');
  assert.ok(t.find('Reactivate'));
  await t.click('Delete');
  await t.confirmWith('Delete');
  assert.equal(t.saved().members.some((m) => m.name === 'Jo'), false);
  assert.equal(t.row('Jo'), undefined, 'back on the list, without Jo');
});

test('Invite code toggles to Hide code and carries the family and member ids', async () => {
  const t = await setup();
  await t.click('Members');
  await t.open('Sam');
  await t.click('Invite code');
  const code = t.box.querySelector('.cf-code').textContent;
  assert.deepEqual(decodeInvite(code), { v: 2, familyId: 'fam1', memberId: t.sam, ownerName: 'Alex', memberName: 'Sam' });
  await t.click('Hide code');
  assert.equal(t.box.querySelector('.cf-code'), null);
});

test('Shared projects: Manage access grants and deactivates one member\'s access', async () => {
  const t = await setup();
  await t.click('Shared projects');
  await t.open("Sam's space");
  await t.tab('Members');
  const panel = t.box.querySelector('.cf-access');
  await t.click('Give access', [...panel.querySelectorAll('li')].find((li) => li.textContent.includes('Jo')));
  assert.ok(t.saved().projects.find((p) => p.projectId === P2).access.some((a) => a.memberId === t.jo));
  await t.click('Shared projects');
  await t.open('Family trip');
  await t.tab('Members');
  const trip = t.box.querySelector('.cf-access');
  await t.click('Deactivate', [...trip.querySelectorAll('li')].find((li) => li.textContent.includes('Sam')));
  await t.confirmWith('Deactivate');
  assert.equal(t.saved().projects.find((p) => p.projectId === P1).access.find((a) => a.memberId === t.sam).status, 'deactivated');
});

test('Shared projects: Share a project protects it and adds it', async () => {
  const t = await setup();
  await t.click('Shared projects');
  await t.click('Share a project');
  assert.equal(t.find('Family Spaces'), undefined, 'the data Project is never offered');
  await t.click('Recipes');
  assert.ok(t.fake.log.includes('cf:protectSpace'));
  assert.ok(t.saved().projects.some((p) => p.projectId === P3 && p.name === 'Recipes'));
});

test('Activity filters by member and by Project', async () => {
  const t = await setup();
  await t.click('Activity');
  const all = t.box.querySelectorAll('.cf-log li').length;
  assert.equal(all, 8);
  const [memberSel, projectSel] = t.box.querySelectorAll('select');
  memberSel.value = t.jo;
  memberSel.dispatchEvent(new t.doc.defaultView.Event('change'));
  assert.equal(t.box.querySelectorAll('.cf-log li').length, 2);
  memberSel.value = '';
  projectSel.value = P2;
  projectSel.dispatchEvent(new t.doc.defaultView.Event('change'));
  assert.equal(t.box.querySelectorAll('.cf-log li').length, 2);
});

test('Leave owner role: double check, family ended, setup cleared, logout step shown', async () => {
  const t = await setup();
  await t.click('Settings');
  await t.click('Leave owner role');
  assert.match(t.doc.querySelector('.cf-confirm').textContent, /I've told Sam and Jo/);
  await t.confirmWith('Leave owner role');
  assert.equal(t.saved().family.status, 'ended');
  assert.equal(await t.store.load(), null);
  assert.match(t.box.textContent, /Log out of all devices/);
  await t.click('Open claude.ai settings');
  assert.deepEqual(t.log, ['logoutAll']);
});

test('legacy owner config migrates on first load', async () => {
  const claude = fakeClaude({ projects: [{ uuid: P1, name: 'Study' }] });
  const t = await setup({ cfg: { role: 'owner', ownerName: 'Alex', members: [{ name: 'Sam', projectId: P1 }], browserId: 'b', agreedAt: 't' }, cached: null, claude });
  const cfg = await t.store.load();
  assert.equal(cfg.familyId, 'famNew1');
  assert.equal(cfg.members, undefined);
  const migrated = claude.families.get('famNew1');
  assert.deepEqual(migrated.members.map((m) => m.name), ['Sam']);
  assert.equal(migrated.projects[0].name, 'Study');
});

test('buttons carry cf-primary / cf-good / cf-warn / cf-danger by action', async () => {
  const t = await setup();
  await t.click('Members');
  assert.ok(t.find('Add member').classList.contains('cf-primary'));
  await t.open('Sam');
  assert.ok(t.find('Deactivate').classList.contains('cf-warn'));
  await t.click('Deactivate');
  await t.confirmWith('Deactivate');
  assert.ok(t.find('Reactivate').classList.contains('cf-good'));
  assert.ok(t.find('Delete').classList.contains('cf-danger'));
});

test('no setup links to the welcome page', async () => {
  const t = await setup({ cfg: null, cached: null });
  await t.click('Start setup');
  assert.deepEqual(t.log, ['welcome']);
});

test('claude.ai unreachable: the console shows this browser\'s copy with a notice', async () => {
  const offline = { call: async () => { throw Object.assign(new Error('Sign in'), { signedOut: true }); }, families: new Map(), log: [] };
  const t = await setup({ claude: offline });
  assert.match(t.box.textContent, /Showing this browser's copy/);
  await t.click('Members');
  assert.ok(t.row('Sam'));
});

test('without ctx and without a hash the console opens on Overview', async () => {
  const ctx = makeCtx();
  const { doc: famDoc } = seed(ctx);
  const { doc } = makeDom();
  const box = doc.createElement('main');
  doc.body.append(box);
  const store = createStore(fakeArea());
  await store.save(ownerCfg);
  const fake = fakeClaude({ doc: famDoc, projects: [{ uuid: 'fam1', name: 'Claude Family' }] });
  await renderConsole(box, { store, callClaude: fake.call, requestSignOut: async () => {}, openWelcome() {}, openLogoutAll() {} });
  assert.equal(box.querySelectorAll('.cf-stat').length, 4);
});

test('data file missing but the Project is still there: Restore writes into the same Project', async () => {
  const claude = fakeClaude({ projects: [{ uuid: 'fam1', name: 'Claude Family' }] });
  const t = await setup({ claude });
  await t.click('Restore from this browser');
  assert.equal((await t.store.load()).familyId, 'fam1');
  assert.equal(claude.families.get('fam1').members.length, 2);
  assert.ok(!claude.log.includes('cf:createFamily'));
});

test('data Project deleted (docs read 404s): Restore makes a new Project', async () => {
  const claude = fakeClaude({ projects: [], gone: new Set(['fam1']) });
  const t = await setup({ claude });
  assert.match(t.box.textContent, /Family data is missing/);
  await t.click('Restore from this browser');
  assert.equal((await t.store.load()).familyId, 'famNew1');
});

test('create reuses an empty or ended Family Spaces Project and refuses when an active one exists', async () => {
  const ctx = makeCtx();
  const { doc } = seed(ctx);
  const store = createStore(fakeArea());
  const empty = fakeClaude({ findFamily: 'famOld' });
  const svc = createFamilyService({ callClaude: empty.call, store, ctx });
  await svc.create('Alex');
  assert.equal(svc.familyId, 'famOld');
  assert.ok(!empty.log.includes('cf:createFamily'));
  const ended = fakeClaude({ findFamily: 'fam1', doc: { ...doc, family: { ...doc.family, status: 'ended' } } });
  const svc2 = createFamilyService({ callClaude: ended.call, store, ctx });
  await svc2.create('Alex');
  assert.equal(svc2.familyId, 'fam1');
  assert.equal(ended.families.get('fam1').family.status, 'active');
  const active = fakeClaude({ findFamily: 'fam1', doc });
  await assert.rejects(createFamilyService({ callClaude: active.call, store, ctx }).create('Alex'), (e) => e.code === 'family-exists' && e.familyId === 'fam1');
});

test('Members: Add project gives a member an already-shared Project or shares a new one for them', async () => {
  const t = await setup();
  await t.click('Members');
  await t.open('Jo');
  await t.tab('Projects');
  await t.click('Add project');
  const panel = t.box.querySelector('.cf-add-project');
  assert.ok(panel);
  assert.equal(t.find('Family trip', panel), undefined, 'Jo already has Family trip');
  assert.equal(t.find('Family Spaces', panel), undefined, 'never the data Project');
  await t.click("Sam's space", panel);
  assert.ok(t.saved().projects.find((p) => p.projectId === P2).access.some((a) => a.memberId === t.jo));
  await t.click('Add project');
  await t.click('Recipes', t.box.querySelector('.cf-add-project'));
  const recipes = t.saved().projects.find((p) => p.projectId === P3);
  assert.equal(recipes.name, 'Recipes');
  assert.ok(recipes.access.some((a) => a.memberId === t.jo));
  assert.ok(t.fake.log.includes('cf:protectSpace'));
});

test('member and Project pages have Manage, Projects/Members and Activity tabs', async () => {
  const t = await setup();
  await t.click('Members');
  await t.open('Sam');
  assert.deepEqual([...t.box.querySelectorAll('.cf-tabs button')].map((b) => b.textContent), ['Manage', 'Projects', 'Activity']);
  await t.tab('Projects');
  const rows = [...t.box.querySelectorAll('.cf-access li')].map((li) => li.textContent);
  assert.equal(rows.length, 2);
  assert.ok(rows.some((r) => r.includes('Family trip')));
  await t.tab('Activity');
  assert.equal(t.box.querySelectorAll('.cf-log li').length, 3);
  await t.click('Shared projects');
  await t.open('Family trip');
  assert.deepEqual([...t.box.querySelectorAll('.cf-tabs button')].map((b) => b.textContent), ['Manage', 'Members', 'Activity']);
  await t.tab('Activity');
  assert.equal(t.box.querySelectorAll('.cf-log li').length, 3);
  await t.click('← Shared projects');
  assert.ok(t.row('Family trip'));
});

test("the console brings every shared Project's instructions up to date once per wording version", async () => {
  const { FAMILY_RULES_VERSION } = await import('../src/lib/copy.js');
  const t = await setup();
  const protects = t.fake.log.filter((x) => x === 'cf:protectSpace').length;
  assert.equal(protects, 2, 'both shared Projects');
  assert.equal(await t.store.getInstructionsVersion(), FAMILY_RULES_VERSION);
});

test('Settings: the Owner edits the Project instructions; every active shared Project is rewritten; Reset goes back to the default', async () => {
  const { familyRules } = await import('../src/lib/copy.js');
  const t = await setup();
  await t.click('Settings');
  const box = t.box.querySelector('textarea.cf-rules');
  assert.equal(box.value, familyRules());
  const before = t.fake.log.filter((x) => x === 'cf:protectSpace').length;
  box.value = 'Be kind.\n- Never use connectors.';
  await t.click('Save instructions');
  assert.equal(t.saved().family.rules, 'Be kind.\n- Never use connectors.');
  assert.equal(t.fake.log.filter((x) => x === 'cf:protectSpace').length - before, 2);
  assert.equal(t.fake.lastProtect.rules, 'Be kind.\n- Never use connectors.');
  await t.click('Reset to default');
  assert.equal(t.saved().family.rules, null);
  assert.equal(t.box.querySelector('textarea.cf-rules').value, familyRules());
});

test('a finished action says what happened in a toast', async () => {
  const t = await setup();
  await t.click('Members');
  await t.open('Jo');
  await t.click('Deactivate');
  await t.confirmWith('Deactivate');
  assert.equal(t.doc.querySelector('.cf-toast').textContent, 'Jo deactivated');
});

test('Replay the explainer opens full screen and closes with ×, Escape or I agree', async () => {
  const t = await setup();
  await t.click('Settings');
  await t.click('Replay');
  const overlay = t.doc.querySelector('.cf-overlay');
  assert.ok(overlay, 'full-screen overlay');
  assert.equal(overlay.getAttribute('role'), 'dialog');
  assert.ok(overlay.querySelector('.cf-risks, .cf-agreement'));
  await t.click('Close', overlay);
  assert.equal(t.doc.querySelector('.cf-overlay'), null);
  await t.click('Replay');
  t.doc.dispatchEvent(new t.doc.defaultView.KeyboardEvent('keydown', { key: 'Escape' }));
  await tick(5);
  assert.equal(t.doc.querySelector('.cf-overlay'), null);
});

test('the Owner replay starts with the risks screen, then the explainer', async () => {
  const t = await setup();
  await t.click('Settings');
  await t.click('Replay');
  const overlay = t.doc.querySelector('.cf-overlay');
  assert.ok(overlay.querySelector('.cf-risks'));
  const tickBox = overlay.querySelector('.cf-risks input[type="checkbox"]');
  tickBox.checked = true;
  tickBox.dispatchEvent(new t.doc.defaultView.Event('change'));
  await t.click('Continue', overlay);
  assert.ok(overlay.querySelector('.cf-agreement'));
  assert.equal(overlay.querySelector('.cf-risks'), null);
});
