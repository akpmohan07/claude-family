// Paste into the DevTools console on claude.ai (signed in). Calls every READ endpoint Claude Family uses
// and prints a table. No writes. Re-run before each release: these are internal, undocumented calls.
(async () => {
  const rows = [];
  const hit = async (label, path) => {
    try {
      const r = await fetch(path, { credentials: 'include' });
      rows.push({ endpoint: label, status: r.status, ok: r.ok });
      return r.ok ? r.json() : null;
    } catch (e) {
      rows.push({ endpoint: label, status: String(e), ok: false });
      return null;
    }
  };
  const orgs = await hit('organizations', '/api/organizations');
  await hit('account', '/api/account');
  const org = orgs?.find((o) => o.capabilities?.includes('chat'))?.uuid;
  if (org) {
    const base = `/api/organizations/${org}`;
    const projects = await hit('projects_v2', `${base}/projects_v2?is_archived=false&limit=30&offset=0`);
    const p = projects?.data?.[0]?.uuid;
    if (p) {
      await hit('project', `${base}/projects/${p}`);
      const chats = await hit('project conversations_v2', `${base}/projects/${p}/conversations_v2?limit=30&offset=0`);
      const c = chats?.data?.[0]?.uuid;
      if (c) await hit('chat_conversation', `${base}/chat_conversations/${c}`);
      await hit('project docs', `${base}/projects/${p}/docs`);
    }
  }
  console.table(rows);
})();
