// Page helpers shared by the owner and member views.
import { LANDMARKS } from './landmarks.js';
import { parsePath } from '../lib/paths.js';

export function markReady(doc) {
  doc.documentElement.classList.add('cf-ready');
}

export function setChecking(doc, on) {
  doc.documentElement.classList.toggle('cf-checking', on);
}

// Calls onChange after the page adds or removes elements (batched to one call per frame).
export function observe(root, onChange) {
  const win = (root.ownerDocument ?? root).defaultView;
  const later = win.requestAnimationFrame?.bind(win) ?? ((fn) => win.setTimeout(fn, 16));
  let queued = false;
  const mo = new win.MutationObserver(() => {
    if (queued) return;
    queued = true;
    later(() => {
      queued = false;
      onChange();
    });
  });
  mo.observe(root, { childList: true, subtree: true });
  return () => mo.disconnect();
}

function targetOf(a) {
  try {
    return parsePath(new URL(a.getAttribute('href'), 'https://claude.ai').pathname);
  } catch {
    return { kind: 'other' };
  }
}

// Owner view: hide member chats everywhere; hide member Projects except their cards on /projects.
export function hideOwnerItems(root, { isMemberChat, isUnknownChat = () => false, onUnknown = () => {}, memberProjectIds, memberProjectNames = new Set(), onProjectsPage }) {
  let count = 0;
  const hide = (n) => {
    if (!n.classList.contains('cf-hidden')) count++;
    n.classList.add('cf-hidden');
  };
  for (const a of root.querySelectorAll('a[href]')) {
    const t = targetOf(a);
    if (t.kind === 'chat') {
      const item = a.closest('li') ?? a;
      const unknown = isUnknownChat(t.id);
      item.classList.toggle('cf-pending', unknown); // covered until we know whose chat it is
      if (unknown) onUnknown(t.id);
      else if (isMemberChat(t.id)) hide(item);
    }
    if (t.kind === 'project' && memberProjectIds.has(t.id)) {
      if (onProjectsPage && !a.closest(LANDMARKS.sidebar)) continue;
      hide(a.closest('li') ?? a);
    }
  }
  if (memberProjectNames.size) {
    for (const o of root.querySelectorAll('[role="option"], [role="menuitem"]')) {
      if (memberProjectNames.has(o.textContent.trim())) hide(o);
    }
  }
  return count;
}

// A short fixed notice at the top of claude.ai (e.g. when the member view can't start).
// With an action, the text sits in a <span> followed by one button.
export function showBanner(doc, text, action = null) {
  let el = doc.getElementById('cf-banner');
  if (!el) {
    el = doc.createElement('div');
    el.id = 'cf-banner';
    el.setAttribute('role', 'alert');
    doc.body.append(el);
  }
  if (!action) {
    el.textContent = text;
    return;
  }
  const span = doc.createElement('span');
  span.textContent = text;
  const b = doc.createElement('button');
  b.type = 'button';
  b.textContent = action.label;
  b.addEventListener('click', action.onClick);
  el.replaceChildren(span, b);
}

// Member view: a full-page cover when they can't use any Project (paused, removed, family ended).
export function showBlocked(doc, text, action) {
  let el = doc.getElementById('cf-blocked');
  if (!el) {
    el = doc.createElement('div');
    el.id = 'cf-blocked';
    el.setAttribute('role', 'alertdialog');
    doc.body.append(el);
  }
  const p = doc.createElement('p');
  p.textContent = text;
  const b = doc.createElement('button');
  b.type = 'button';
  b.textContent = action.label;
  b.addEventListener('click', action.onClick);
  el.replaceChildren(p, b);
}
