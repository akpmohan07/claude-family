// claude.ai's internal API (undocumented; see docs/api-notes.md). Same-origin calls from the content script only.

export class ApiError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PAGE = 100;

export function createApi({ fetchImpl = (...a) => fetch(...a) } = {}) {
  async function request(method, path, body) {
    const init = { method, credentials: 'include', headers: { accept: 'application/json' } };
    if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetchImpl(`/api${path}`, init);
    let data = null;
    try {
      data = await res.json();
    } catch {
      // empty body (e.g. 204)
    }
    if (!res.ok) {
      throw new ApiError(`${res.status} ${method} ${path}`, { status: res.status, code: data?.error?.details?.error_code });
    }
    return data;
  }
  const get = (path) => request('GET', path);
  const org = (orgId) => `/organizations/${orgId}`;

  async function allPages(path, pick) {
    const out = [];
    for (let offset = 0; ; offset += PAGE) {
      const sep = path.includes('?') ? '&' : '?';
      const page = await get(`${path}${sep}limit=${PAGE}&offset=${offset}`);
      out.push(...page.data.map(pick));
      if (!page.pagination?.has_more) return out;
    }
  }

  return {
    async isSignedIn() {
      try {
        await get('/organizations');
        return true;
      } catch (e) {
        if (e.status === 403 && e.code === 'account_session_invalid') return false;
        throw e;
      }
    },
    async getOrgId() {
      const orgs = await get('/organizations');
      const chat = orgs.find((o) => o.capabilities?.includes('chat')) ?? orgs[0];
      if (!chat) throw new ApiError('No claude.ai organization found');
      return chat.uuid;
    },
    listProjects: (orgId) => allPages(`${org(orgId)}/projects_v2?is_archived=false`, ({ uuid, name }) => ({ uuid, name })),
    async getProject(orgId, id) {
      const { uuid, name, memory_general_enabled, prompt_template } = await get(`${org(orgId)}/projects/${id}`);
      return { uuid, name, memory_general_enabled, prompt_template: prompt_template ?? '' };
    },
    listProjectChats: (orgId, projectId) =>
      allPages(`${org(orgId)}/projects/${projectId}/conversations_v2`, ({ uuid, name, updated_at }) => ({ uuid, name, updated_at })),
    // One call classifies the recent chats the sidebar shows.
    async listRecentChats(orgId) {
      const page = await get(`${org(orgId)}/chat_conversations_v2?limit=${PAGE}&offset=0`);
      return page.data.map((c) => ({ uuid: c.uuid, projectId: c.project?.uuid ?? c.project_uuid ?? null }));
    },
    async getChatProject(orgId, chatId) {
      return (await get(`${org(orgId)}/chat_conversations/${chatId}`)).project_uuid ?? null;
    },
    async getAccountName() {
      const a = await get('/account');
      return a?.display_name || a?.full_name || null;
    },
    async createProject(orgId, name) {
      const p = await request('POST', `${org(orgId)}/projects`, { name, description: '', is_private: true });
      return { uuid: p.uuid, name: p.name };
    },
    async setProjectInstructions(orgId, projectId, text) {
      await request('PUT', `${org(orgId)}/projects/${projectId}`, { prompt_template: text });
    },
    async setProjectMemorySharing(orgId, projectId, enabled) {
      await request('PUT', `${org(orgId)}/projects/${projectId}/settings`, { memory_general_enabled: !!enabled });
    },
    // Knowledge files: the family data store (docs/schema). The list includes each file's content.
    async listDocs(orgId, projectId) {
      const docs = await get(`${org(orgId)}/projects/${projectId}/docs`);
      return docs.map(({ uuid, file_name, content, created_at }) => ({ uuid, file_name, content, created_at }));
    },
    async createDoc(orgId, projectId, { file_name, content }) {
      const d = await request('POST', `${org(orgId)}/projects/${projectId}/docs`, { file_name, content, origin: 'typed_text' });
      return { uuid: d.uuid };
    },
    async deleteDoc(orgId, projectId, docId) {
      await request('DELETE', `${org(orgId)}/projects/${projectId}/docs/${docId}`);
    },
  };
}
