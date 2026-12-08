// The only place that knows claude.ai's markup. Stable attributes only (see docs/api-notes.md).
export const LANDMARKS = {
  sidebar: 'aside[aria-label="Sidebar"], [data-testid="sidebar"]',
  // Every sidebar claude.ai draws: the full one and the narrow icon rail (nav outside the aside at some widths).
  sidebarAll: '[data-testid="sidebar"], nav[aria-label="Sidebar"]',
  main: 'main[role="main"]',
  newChat: 'a[href="/new"], a[href^="/new?"], [aria-label="New task"], [aria-label="New from a template"]',
  userMenu: '[data-testid="user-menu-button"]',
  composer: '[data-testid="chat-input"]',
  // Project rows on /projects have no stable container; the label goes after the name link.
  projectCard: null,
  // The Memory dialog's switch; matched together with MEMORY_TOGGLE_LABEL (its aria-labelledby text).
  memoryToggle: '[role="dialog"] [role="switch"]',
};

export const MEMORY_TOGGLE_LABEL = 'Use account memory';
