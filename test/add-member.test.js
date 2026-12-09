import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderAddMember } from '../src/ui/add-member.js';
import { RelayError } from '../src/lib/relay.js';
import { makeDom, tick } from './helpers/dom.js';

const projects = [
  { uuid: 'p1', name: 'Sam Professional Development' },
  { uuid: 'p2', name: 'panther' },
];

function setup({ existing = [], relay = {} } = {}) {
  const { doc } = makeDom();
  const box = doc.createElement('div');
  doc.body.append(box);
  const calls = [];
  const added = [];
  const callClaude = async (type, payload = {}) => {
    calls.push({ type, ...payload });
    if (relay[type]) return relay[type](payload);
    if (type === 'cf:listProjects') return projects;
    if (type === 'cf:createProject') return { uuid: 'new1', name: payload.name };
    if (type === 'cf:protectSpace') return null;
    throw new Error('unexpected ' + type);
  };
  renderAddMember(box, { callClaude, ownerName: 'Alex', existing, onAdded: async (r) => { added.push(r); return `code-for-${r.name}`; } });
  const buttons = () => [...box.querySelectorAll('button')];
  const click = async (text) => {
    const b = buttons().find((x) => x.textContent === text);
    assert.ok(b, `no button "${text}" in: ${buttons().map((x) => x.textContent).join(' | ')}`);
    b.click();
    await tick(5);
  };
  const typeName = (v) => { box.querySelector('input').value = v; };
  return { box, calls, added, click, typeName, buttons };
}

test('pick path switches memory sharing off, then hands back a working invite', async () => {
  const t = setup();
  t.typeName('Sam');
  await t.click('Next');
  await t.click('Sam Professional Development');
  assert.deepEqual(t.calls.map((c) => c.type), ['cf:listProjects', 'cf:protectSpace']);
  assert.deepEqual(t.calls[1], { type: 'cf:protectSpace', projectId: 'p1' });
  assert.equal(t.added.length, 1);
  assert.deepEqual({ name: t.added[0].name, projectId: t.added[0].projectId, projectName: t.added[0].projectName }, { name: 'Sam', projectId: 'p1', projectName: 'Sam Professional Development' });
  assert.equal(t.box.querySelector('.cf-code').textContent, 'code-for-Sam');
  assert.match(t.box.textContent, /Install Family Spaces before opening Claude, then paste this code\./);
});

test('create path names the Project after the member', async () => {
  const t = setup();
  t.typeName('Jo');
  await t.click('Next');
  await t.click("Create a new space: Jo's space");
  assert.deepEqual(t.calls.find((c) => c.type === 'cf:createProject'), { type: 'cf:createProject', name: "Jo's space" });
  assert.equal(t.added[0].member.projectId, 'new1');
});

test('existing member Projects are not offered', async () => {
  const t = setup({ existing: [{ name: 'Sam', projectId: 'p1' }] });
  t.typeName('Jo');
  await t.click('Next');
  const labels = t.buttons().map((b) => b.textContent);
  assert.ok(!labels.includes('Sam Professional Development'));
  assert.ok(labels.includes('panther'));
});

test('a name that already has a space is refused before loading Projects', async () => {
  const t = setup({ existing: [{ name: 'Sam', projectId: 'p1' }] });
  t.typeName('sam');
  await t.click('Next');
  assert.match(t.box.textContent, /sam already has a space\./);
  assert.equal(t.calls.length, 0);
});

test('signed out: shows the retry message and adds nothing', async () => {
  const t = setup({ relay: { 'cf:listProjects': async () => { throw new RelayError('Invalid authorization', { signedOut: true }); } } });
  t.typeName('Jo');
  await t.click('Next');
  assert.match(t.box.textContent, /Sign in to claude\.ai in this browser, then press Retry\./);
  assert.ok(t.buttons().some((b) => b.textContent === 'Retry'));
  assert.equal(t.added.length, 0);
});

test('a failed memory switch adds nothing and shows the error', async () => {
  const t = setup({ relay: { 'cf:protectSpace': async () => { throw new Error('500 /projects/p2'); } } });
  t.typeName('Jo');
  await t.click('Next');
  await t.click('panther');
  assert.equal(t.added.length, 0);
  assert.match(t.box.textContent, /500 \/projects\/p2/);
});

test('review#6: any error offers Retry and Back, not only signed-out', async () => {
  const t = setup({ relay: { 'cf:listProjects': async () => { throw new Error('claude.ai did not answer.'); } } });
  t.typeName('Jo');
  await t.click('Next');
  const labels = t.buttons().map((b) => b.textContent);
  assert.ok(labels.includes('Retry'));
  assert.ok(labels.includes('Back'));
});
