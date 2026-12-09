// Hiding by stylesheet. claude.ai's own redraws can rewrite an element's classes, but not our <style>,
// so these rules keep things hidden between redraws. (Classes set by dom.js/member.js stay as a backup.)

const SIDEBARS = ['[data-testid="sidebar"]', 'nav[aria-label="Sidebar"]'];
const HIDE = ' { display: none !important; }';
const esc = (id) => String(id).replace(/["\\]/g, '\\$&');
const block = (selectors) => (selectors.length ? `${selectors.join(',\n')}${HIDE}\n` : '');

export function ownerCss({ memberChatIds, memberProjectIds, scopeToSidebar }) {
  const chatSel = (id) => `a[href*="/chat/${esc(id)}"]`;
  const chats = memberChatIds.flatMap((id) => (scopeToSidebar ? SIDEBARS.map((s) => `${s} ${chatSel(id)}`) : [chatSel(id)]));
  const projects = memberProjectIds.flatMap((id) => SIDEBARS.map((s) => `${s} a[href*="/project/${esc(id)}"]`));
  return block([...chats, ...projects]);
}

// claude.ai reserves the sidebar's width with these offsets; reset them when the bar is gone.
const NO_LEFT_BAR = `div:has(> div > #page) { margin-left: 0 !important; }\n#page { margin-left: 0 !important; }\n`;

export function memberCss({ projectIds, chatIds }) {
  const notOwnChat = chatIds.map((id) => `:not([href*="/chat/${esc(id)}"])`).join('');
  const notOwnProject = projectIds.map((id) => `:not([href*="/project/${esc(id)}"])`).join('');
  // No left bar at all for members: their Project page and the chat header link are the way around.
  const leftBar = block(['[data-testid="sidebar"]', 'nav[aria-label="Sidebar"]', 'aside[aria-label="Sidebar"]']) + NO_LEFT_BAR;
  // Chats can be pinned; the Project can't, and chats can't leave the Project.
  const moves = block(['[data-testid="move-to-project-trigger"]', '[data-testid*="remove-from-project"]',
    'button[aria-label="Pin project"]', 'button[aria-label="Unpin project"]',
    'button[aria-label^="Pin project"]', 'button[aria-label^="Unpin project"]']); // incl. "Pin project, <name>" on the Projects list
  return leftBar + moves + block([
    ...SIDEBARS.map((s) => `${s} a[href]${notOwnProject}${notOwnChat}`),
    ...SIDEBARS.map((s) => `${s} button:not([aria-label="Hide sidebar"]):not([aria-label="Show sidebar"])`),
    ...SIDEBARS.flatMap((s) => [`${s} [role="radiogroup"]`, `${s} [aria-label="Mode"]`]), // Chat/Code switch box
    `a[href*="/chat/"]${notOwnChat}`,
    `a[href*="/project/"]${notOwnProject}`,
    'a[href="/new"]', 'a[href^="/new?"]', '[aria-label="New task"]', '[aria-label="New from a template"]',
    'a[href^="/projects/create"]', 'a[href^="/projects/new"]', 'button[aria-label="New project"]', // members don't create Projects
  ]);
}

export function applyRules(doc, css) {
  let style = doc.getElementById('cf-rules');
  if (!style) {
    style = doc.createElement('style');
    style.id = 'cf-rules';
    (doc.head ?? doc.documentElement).append(style);
  }
  if (style.textContent !== css) style.textContent = css;
}
