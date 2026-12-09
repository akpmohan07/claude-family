// Chat IDs in one Project. Grows only: a refresh never drops an ID added locally (e.g. a chat just created).

export function createChatCache({ load }) {
  const ids = new Set();
  return {
    has: (id) => ids.has(id),
    ids: () => [...ids],
    add: (id) => void ids.add(id),
    async refresh() {
      for (const id of await load()) ids.add(id);
    },
    get size() {
      return ids.size;
    },
  };
}
