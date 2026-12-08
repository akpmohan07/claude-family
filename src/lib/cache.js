// Chat IDs in one Project. Grows only: a refresh never drops an ID added locally (e.g. a chat just created).

// saved/onSave: IDs kept in chrome.storage between page loads (IDs only, never chat content).
export function createChatCache({ load, saved = [], onSave = () => {} }) {
  const ids = new Set(saved);
  return {
    has: (id) => ids.has(id),
    ids: () => [...ids],
    add: (id) => void ids.add(id),
    async refresh() {
      for (const id of await load()) ids.add(id);
      await onSave([...ids]);
    },
    get size() {
      return ids.size;
    },
  };
}
