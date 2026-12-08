// Member console (plan Task 8).
import { h } from './dom.js';

export function renderMemberConsole(box) {
  const { el } = h(box.ownerDocument);
  box.replaceChildren(el('h1', null, 'Claude Family'));
}
