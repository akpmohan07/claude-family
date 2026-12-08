import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/lib/api.js';
import { fakeFetch } from './helpers/fakes.js';

const ORG = '/api/organizations/org1';
const orgs = [{ uuid: 'apiorg', capabilities: ['api'] }, { uuid: 'org1', capabilities: ['chat', 'claude_pro'] }];
const signedOutBody = { type: 'error', error: { type: 'permission_error', message: 'Invalid authorization', details: { error_code: 'account_session_invalid' } } };

test('every request is same-origin /api with credentials included', async () => {
  const f = fakeFetch({ '/api/organizations': { body: orgs } });
  await createApi({ fetchImpl: f }).getOrgId();
  assert.equal(f.calls[0].url, '/api/organizations');
  assert.equal(f.calls[0].init.credentials, 'include');
});

test('getOrgId picks the org with the chat capability', async () => {
  assert.equal(await createApi({ fetchImpl: fakeFetch({ '/api/organizations': { body: orgs } }) }).getOrgId(), 'org1');
});

test('isSignedIn: 200 true, session-invalid 403 false, other errors throw', async () => {
  assert.equal(await createApi({ fetchImpl: fakeFetch({ '/api/organizations': { body: orgs } }) }).isSignedIn(), true);
  assert.equal(await createApi({ fetchImpl: fakeFetch({ '/api/organizations': { status: 403, body: signedOutBody } }) }).isSignedIn(), false);
  await assert.rejects(createApi({ fetchImpl: fakeFetch({ '/api/organizations': { status: 500, body: {} } }) }).isSignedIn(), ApiError);
});

test('ApiError carries status and the claude.ai error code', async () => {
  const api = createApi({ fetchImpl: fakeFetch({ '/api/organizations': { status: 403, body: signedOutBody } }) });
  await assert.rejects(api.getOrgId(), (e) => e instanceof ApiError && e.status === 403 && e.code === 'account_session_invalid');
});

test('listProjects reads every page of projects_v2', async () => {
  const api = createApi({ fetchImpl: fakeFetch({
    [`${ORG}/projects_v2`]: [
      { body: { data: [{ uuid: 'p1', name: 'A', extra: 1 }], pagination: { has_more: true } } },
      { body: { data: [{ uuid: 'p2', name: 'B' }], pagination: { has_more: false } } },
    ],
  }) });
  assert.deepEqual(await api.listProjects('org1'), [{ uuid: 'p1', name: 'A' }, { uuid: 'p2', name: 'B' }]);
});

test('listProjectChats follows pagination', async () => {
  const f = fakeFetch({
    [`${ORG}/projects/p1/conversations_v2`]: [
      { body: { data: [{ uuid: 'c1', name: 'one', updated_at: 'u1', project_uuid: 'p1' }], pagination: { has_more: true } } },
      { body: { data: [{ uuid: 'c2', name: 'two', updated_at: 'u2', project_uuid: 'p1' }], pagination: { has_more: false } } },
    ],
  });
  const chats = await createApi({ fetchImpl: f }).listProjectChats('org1', 'p1');
  assert.deepEqual(chats, [{ uuid: 'c1', name: 'one', updated_at: 'u1' }, { uuid: 'c2', name: 'two', updated_at: 'u2' }]);
  assert.match(f.calls[1].url, /offset=100/);
});

test('getChatProject returns project_uuid or null', async () => {
  const api = createApi({ fetchImpl: fakeFetch({
    [`${ORG}/chat_conversations/c1`]: { body: { uuid: 'c1', project_uuid: 'p1', chat_messages: [{ text: 'secret' }] } },
    [`${ORG}/chat_conversations/c2`]: { body: { uuid: 'c2' } },
  }) });
  assert.equal(await api.getChatProject('org1', 'c1'), 'p1');
  assert.equal(await api.getChatProject('org1', 'c2'), null);
});

test('getProject returns memory_general_enabled', async () => {
  const api = createApi({ fetchImpl: fakeFetch({ [`${ORG}/projects/p1`]: { body: { uuid: 'p1', name: 'A', memory_general_enabled: false, docs_count: 0 } } }) });
  assert.deepEqual(await api.getProject('org1', 'p1'), { uuid: 'p1', name: 'A', memory_general_enabled: false, prompt_template: '' });
});

test('a 404 throws ApiError with status 404', async () => {
  const api = createApi({ fetchImpl: fakeFetch({ [`${ORG}/chat_conversations/zz`]: { status: 404, body: {} } }) });
  await assert.rejects(api.getChatProject('org1', 'zz'), (e) => e instanceof ApiError && e.status === 404);
});

test('createProject posts a private Project and returns uuid and name', async () => {
  const f = fakeFetch({ [`POST ${ORG}/projects`]: { status: 201, body: { uuid: 'p9', name: "Jo's space", is_private: true } } });
  assert.deepEqual(await createApi({ fetchImpl: f }).createProject('org1', "Jo's space"), { uuid: 'p9', name: "Jo's space" });
  assert.equal(f.calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { name: "Jo's space", description: '', is_private: true });
});

test('setProjectMemorySharing PUTs the project settings', async () => {
  const f = fakeFetch({ [`PUT ${ORG}/projects/p1/settings`]: { body: { memory_general_enabled: false } } });
  await createApi({ fetchImpl: f }).setProjectMemorySharing('org1', 'p1', false);
  assert.equal(f.calls[0].init.method, 'PUT');
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { memory_general_enabled: false });
});

test('getAccountName reads display_name, falling back to full_name', async () => {
  assert.equal(await createApi({ fetchImpl: fakeFetch({ '/api/account': { body: { display_name: 'Alex', full_name: 'Alex M' } } }) }).getAccountName(), 'Alex');
  assert.equal(await createApi({ fetchImpl: fakeFetch({ '/api/account': { body: { full_name: 'Alex M' } } }) }).getAccountName(), 'Alex M');
});

test('review#4: listRecentChats returns each recent chat with its Project id', async () => {
  const api = createApi({ fetchImpl: fakeFetch({ [`${ORG}/chat_conversations_v2`]: { body: { data: [{ uuid: 'c1', project: { uuid: 'p1', name: 'A' } }, { uuid: 'c2', project: null }], has_more: true } } }) });
  assert.deepEqual(await api.listRecentChats('org1'), [{ uuid: 'c1', projectId: 'p1' }, { uuid: 'c2', projectId: null }]);
});

test('setProjectInstructions PUTs prompt_template; getProject returns it', async () => {
  const f = fakeFetch({ [`PUT ${ORG}/projects/p1`]: { status: 202, body: {} }, [`GET ${ORG}/projects/p1`]: { body: { uuid: 'p1', name: 'A', memory_general_enabled: false, prompt_template: 'x' } } });
  const api = createApi({ fetchImpl: f });
  await api.setProjectInstructions('org1', 'p1', 'hello');
  assert.equal(f.calls[0].init.method, 'PUT');
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { prompt_template: 'hello' });
  assert.equal((await api.getProject('org1', 'p1')).prompt_template, 'x');
});

test('listDocs maps uuid, file_name, content, created_at', async () => {
  const api = createApi({ fetchImpl: fakeFetch({ [`${ORG}/projects/p/docs`]: { body: [{ uuid: 'd1', file_name: 'owner.json', content: '{}', created_at: '2026-12-08T10:00:00Z', origin: 'typed_text', content_length: 2 }] } }) });
  assert.deepEqual(await api.listDocs('org1', 'p'), [{ uuid: 'd1', file_name: 'owner.json', content: '{}', created_at: '2026-12-08T10:00:00Z' }]);
});

test('createDoc POSTs { file_name, content, origin: "typed_text" }', async () => {
  const f = fakeFetch({ [`POST ${ORG}/projects/p/docs`]: { status: 201, body: { uuid: 'd2' } } });
  assert.deepEqual(await createApi({ fetchImpl: f }).createDoc('org1', 'p', { file_name: 'owner.json', content: '{"a":1}' }), { uuid: 'd2' });
  assert.equal(f.calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { file_name: 'owner.json', content: '{"a":1}', origin: 'typed_text' });
});

test('deleteDoc sends DELETE to /docs/{id}', async () => {
  const f = fakeFetch({ [`DELETE ${ORG}/projects/p/docs/d1`]: { status: 204 } });
  await createApi({ fetchImpl: f }).deleteDoc('org1', 'p', 'd1');
  assert.equal(f.calls[0].init.method, 'DELETE');
  assert.equal(f.calls[0].url, `${ORG}/projects/p/docs/d1`);
});
