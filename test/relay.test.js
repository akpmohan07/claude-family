import { test } from 'vitest';
import assert from 'node:assert/strict';
import { handleRelay, callClaude, RelayError, reloadClaudeTabs } from '../src/lib/relay.js';
import { fakeChrome } from './helpers/fakes.js';

const signedOutError = () => Object.assign(new Error('403'), { status: 403, code: 'account_session_invalid' });

function fakeApi(over = {}) {
  return {
    getOrgId: async () => 'org1',
    isSignedIn: async () => true,
    getAccountName: async () => 'Alex',
    listProjects: async (org) => [{ uuid: 'p1', name: 'Sam Professional Development', org }],
    createProject: async (org, name) => ({ uuid: 'p9', name, org }),
    setProjectMemorySharing: async (org, id, enabled) => ({ org, id, enabled }),
    listProjectChats: async (org, id) => [{ uuid: 'c1', org, id }],
    ...over,
  };
}

test('content side maps each message type to its api call with the org id', async () => {
  const api = fakeApi();
  assert.deepEqual(await handleRelay({ type: 'cf:isSignedIn' }, { api }), { ok: true, data: true });
  assert.deepEqual(await handleRelay({ type: 'cf:accountName' }, { api }), { ok: true, data: 'Alex' });
  assert.equal((await handleRelay({ type: 'cf:listProjects' }, { api })).data[0].org, 'org1');
  assert.deepEqual((await handleRelay({ type: 'cf:createProject', name: "Jo's space" }, { api })).data, { uuid: 'p9', name: "Jo's space", org: 'org1' });
  assert.deepEqual((await handleRelay({ type: 'cf:setMemory', projectId: 'p1', enabled: false }, { api })).data, { org: 'org1', id: 'p1', enabled: false });
  assert.equal((await handleRelay({ type: 'cf:projectChats', projectId: 'p1' }, { api })).data[0].id, 'p1');
});

test('content side reports signed out', async () => {
  const api = fakeApi({ getOrgId: async () => { throw signedOutError(); } });
  const r = await handleRelay({ type: 'cf:listProjects' }, { api });
  assert.equal(r.ok, false);
  assert.equal(r.signedOut, true);
});

test('content side returns other errors as messages and rejects unknown types', async () => {
  const api = fakeApi({ listProjects: async () => { throw new Error('boom'); } });
  assert.deepEqual(await handleRelay({ type: 'cf:listProjects' }, { api }), { ok: false, error: 'boom' });
  assert.deepEqual(await handleRelay({ type: 'cf:nope' }, { api }), { ok: false, error: 'unknown message' });
});

test('extension side uses an existing claude.ai tab', async () => {
  const f = fakeChrome({ tabs: [{ id: 7, url: 'https://claude.ai/new' }], reply: async () => ({ ok: true, data: 42 }) });
  assert.equal(await callClaude(f.chromeApi, 'cf:accountName'), 42);
  assert.equal(f.calls.created.length, 0);
  assert.deepEqual(f.calls.sent[0], { tabId: 7, msg: { type: 'cf:accountName' } });
});

test('extension side opens a background claude.ai tab when none is open', async () => {
  const f = fakeChrome({ reply: async () => ({ ok: true, data: [] }) });
  await callClaude(f.chromeApi, 'cf:listProjects');
  assert.deepEqual(f.calls.created[0], { url: 'https://claude.ai/', active: false });
});

test('extension side retries until the content script answers', async () => {
  let n = 0;
  const f = fakeChrome({
    tabs: [{ id: 7, url: 'https://claude.ai/' }],
    reply: async () => {
      if (++n < 3) throw new Error('Could not establish connection. Receiving end does not exist.');
      return { ok: true, data: 'ready' };
    },
  });
  assert.equal(await callClaude(f.chromeApi, 'cf:isSignedIn', {}, { delayMs: 1 }), 'ready');
  assert.equal(n, 3);
});

test('extension side throws RelayError with signedOut', async () => {
  const f = fakeChrome({ tabs: [{ id: 7, url: 'https://claude.ai/' }], reply: async () => ({ ok: false, error: 'Invalid authorization', signedOut: true }) });
  await assert.rejects(callClaude(f.chromeApi, 'cf:listProjects'), (e) => e instanceof RelayError && e.signedOut === true);
});

test('extension side gives up after its retries', async () => {
  const f = fakeChrome({ tabs: [{ id: 7, url: 'https://claude.ai/' }], reply: async () => { throw new Error('no receiver'); } });
  await assert.rejects(callClaude(f.chromeApi, 'cf:isSignedIn', {}, { delayMs: 1, retries: 3 }), RelayError);
});

// ---- Final review fixes ----
test('review#2: a claude.ai tab without the content script is reloaded once, then answers', async () => {
  let reloaded = false;
  const f = fakeChrome({
    tabs: [{ id: 7, url: 'https://claude.ai/' }],
    reply: async () => {
      if (!reloaded) throw new Error('Could not establish connection. Receiving end does not exist.');
      return { ok: true, data: 'ok' };
    },
  });
  f.chromeApi.tabs.reload = async () => { reloaded = true; };
  assert.equal(await callClaude(f.chromeApi, 'cf:listProjects', {}, { delayMs: 1 }), 'ok');
  assert.equal(reloaded, true);
});

test('review#2: reloadClaudeTabs reloads every open claude.ai tab', async () => {
  const f = fakeChrome({ tabs: [{ id: 1, url: 'https://claude.ai/new' }, { id: 2, url: 'https://example.com/' }, { id: 3, url: 'https://claude.ai/projects' }] });
  const reloaded = [];
  f.chromeApi.tabs.reload = async (id) => void reloaded.push(id);
  await reloadClaudeTabs(f.chromeApi);
  assert.deepEqual(reloaded, [1, 3]);
});

test('cf:protectSpace switches memory off and adds the privacy instructions once, keeping existing ones', async () => {
  const calls = [];
  let prompt = 'Existing notes';
  const api = fakeApi({
    getProject: async () => ({ uuid: 'p1', prompt_template: prompt }),
    setProjectMemorySharing: async (o, id, on) => calls.push(['memory', id, on]),
    setProjectInstructions: async (o, id, text) => { calls.push(['instructions', id]); prompt = text; },
  });
  await handleRelay({ type: 'cf:protectSpace', projectId: 'p1', memberName: 'Jo' }, { api });
  assert.deepEqual(calls, [['memory', 'p1', false], ['instructions', 'p1']]);
  assert.match(prompt, /^\[Claude Family\]/);
  assert.match(prompt, /Jo's private space/);
  assert.match(prompt, /Existing notes$/);
  await handleRelay({ type: 'cf:protectSpace', projectId: 'p1', memberName: 'Jo' }, { api });
  assert.equal(calls.filter(([k]) => k === 'instructions').length, 1);
});

test('cf:markSpace writes a status line and keeps the instructions; cf:spaceStatus reads it', async () => {
  let text = '[Claude Family] private space';
  const api = fakeApi({
    getProject: async () => ({ prompt_template: text }),
    setProjectInstructions: async (_o, _id, t) => { text = t; },
  });
  assert.deepEqual(await handleRelay({ type: 'cf:spaceStatus', projectId: 'p1' }, { api }), { ok: true, data: 'active' });
  await handleRelay({ type: 'cf:markSpace', projectId: 'p1', status: 'ended', note: 'Alex ended Claude Family.' }, { api });
  assert.equal(text, '[Claude Family ended] Alex ended Claude Family.\n\n[Claude Family] private space');
  assert.deepEqual(await handleRelay({ type: 'cf:spaceStatus', projectId: 'p1' }, { api }), { ok: true, data: 'ended' });
});
