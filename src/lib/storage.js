// Per-browser settings in chrome.storage.local. Never holds chat content, cookies or session keys.

const OWNER_KEYS = ['role', 'ownerName', 'familyId', 'members', 'browserId', 'agreedAt'];
const MEMBER_KEYS = ['role', 'ownerName', 'memberName', 'familyId', 'memberId', 'memberProjectId', 'browserId', 'agreedAt'];
const CONFIG_KEYS = [...new Set([...OWNER_KEYS, ...MEMBER_KEYS])];

export function createStore(area) {
  const str = (v) => typeof v === 'string' && v.length > 0;
  const isValid = (d) =>
    d.role === 'owner' ? str(d.ownerName) && (str(d.familyId) || Array.isArray(d.members))
      : d.role === 'member' ? str(d.ownerName) && str(d.memberName) && ((str(d.familyId) && str(d.memberId)) || str(d.memberProjectId))
        : false;

  // Settings that don't match v1 (e.g. left by the POC under the same extension ID) count as "not set up".
  async function load() {
    const d = await area.get(CONFIG_KEYS);
    if (!d.role || !isValid(d)) return null;
    const keys = d.role === 'owner' ? OWNER_KEYS : MEMBER_KEYS;
    return Object.fromEntries(keys.filter((k) => k in d).map((k) => [k, d[k]]));
  }

  async function hasLeftovers() {
    const { role } = await area.get('role');
    return !!role && !(await load());
  }

  async function save(cfg) {
    const keys = cfg.role === 'owner' ? OWNER_KEYS : MEMBER_KEYS;
    const stale = CONFIG_KEYS.filter((k) => !keys.includes(k) || cfg[k] === undefined);
    await area.remove(stale);
    await area.set(Object.fromEntries(keys.filter((k) => cfg[k] !== undefined).map((k) => [k, cfg[k]])));
  }

  async function clear() {
    await area.remove([...CONFIG_KEYS.filter((k) => k !== 'browserId'), 'family', 'chatIds']);
  }

  async function getBrowserId() {
    const { browserId } = await area.get('browserId');
    if (browserId) return browserId;
    const id = crypto.randomUUID();
    await area.set({ browserId: id });
    return id;
  }

  async function updateMembers(fn) {
    const cfg = await load();
    const next = { ...cfg, members: fn(cfg?.members ?? []) };
    await area.set({ members: next.members });
    return next;
  }

  return {
    load,
    async setConfig(partial) {
      await save({ ...(await load()), ...partial });
    },
    // Last owner.json this browser read (family data cache).
    async getFamily() {
      return (await area.get('family')).family ?? null;
    },
    async setFamily(doc) {
      await area.set({ family: doc });
    },
    async getInstructionsVersion() {
      return (await area.get('instructionsVersion')).instructionsVersion ?? 0;
    },
    async setInstructionsVersion(v) {
      await area.set({ instructionsVersion: v });
    },
    // Chat IDs per Project, so a page load inside the 5-minute gate needn't re-fetch chat lists.
    async getChatIds(projectId) {
      return (await area.get('chatIds')).chatIds?.[projectId] ?? null;
    },
    async setChatIds(projectId, ids) {
      const all = (await area.get('chatIds')).chatIds ?? {};
      await area.set({ chatIds: { ...all, [projectId]: ids } });
    },
    hasLeftovers,
    save,
    clear,
    getBrowserId,
    addMember: (m) => updateMembers((list) => [...list, { name: m.name, projectId: m.projectId }]),
    removeMember: (projectId) => updateMembers((list) => list.filter((m) => m.projectId !== projectId)),
    async getFlow() {
      return (await area.get('onboarding')).onboarding ?? null;
    },
    async setFlow(state) {
      if (state == null) await area.remove('onboarding');
      else await area.set({ onboarding: state });
    },
    async setSignOutPending(on) {
      await area.set({ signOutPending: !!on });
    },
    async isSignOutPending() {
      return (await area.get('signOutPending')).signOutPending === true;
    },
    async setClearAfterSignOut(on) {
      await area.set({ clearAfterSignOut: !!on });
    },
    async isClearAfterSignOut() {
      return (await area.get('clearAfterSignOut')).clearAfterSignOut === true;
    },
    // Verified signed out: record when, drop the request flags.
    async markSignedOut() {
      await area.set({ signedOutAt: new Date().toISOString(), clearAfterSignOut: false, signOutPending: false });
    },
  };
}
