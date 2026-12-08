// The 5-minute gate: every trigger that would fetch from claude.ai (page load, tab back in view,
// window focus) goes through it, and the time is kept in chrome.storage, so all tabs share one gate.
export const GATE_MS = 5 * 60_000;

export function createGate(area, name, { minGapMs = GATE_MS, now = () => Date.now() } = {}) {
  const key = `gate:${name}`;
  return {
    async pass() {
      const last = (await area.get(key))[key];
      if (last !== undefined && now() - last < minGapMs) return false;
      await area.set({ [key]: now() });
      return true;
    },
  };
}

export const openGate = { pass: async () => true };
