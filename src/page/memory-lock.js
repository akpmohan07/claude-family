// Member view: the Project's "Use account memory" switch stays visible but can't be changed.
// Events are stopped at the window in the capture phase, before claude.ai's own handlers see them.
import { LANDMARKS, MEMORY_TOGGLE_LABEL } from './landmarks.js';
import { memoryNote } from '../lib/copy.js';

const BLOCKED = ['click', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'keydown', 'keyup', 'change', 'input'];

function labelOf(sw, doc) {
  const ids = (sw.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  const text = ids.map((id) => doc.getElementById(id)?.textContent ?? '').join(' ');
  return (text || sw.getAttribute('aria-label') || '').trim();
}

function installBlocker(doc) {
  const win = doc.defaultView;
  if (win.__cfMemoryBlocker) return;
  win.__cfMemoryBlocker = true;
  const stop = (e) => {
    if (!(e.target instanceof win.Element) || !e.target.closest('[data-cf-locked]')) return;
    if (e.type.startsWith('key') && ![' ', 'Enter', 'Spacebar'].includes(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  for (const type of BLOCKED) win.addEventListener(type, stop, true);
}

export function lockMemoryToggle(root, { ownerName }) {
  const doc = root.ownerDocument ?? root;
  const sw = [...root.querySelectorAll(LANDMARKS.memoryToggle)].find((s) => labelOf(s, doc).includes(MEMORY_TOGGLE_LABEL));
  if (!sw) return false;
  installBlocker(doc);
  const group = sw.closest('[role="group"]') ?? sw.parentElement;
  group.setAttribute('data-cf-locked', '');
  group.classList.add('cf-locked');
  sw.setAttribute('aria-disabled', 'true');
  for (const input of group.querySelectorAll('input')) input.disabled = true;
  if (!group.querySelector('.cf-lock-note') && !group.nextElementSibling?.classList.contains('cf-lock-note')) {
    const note = doc.createElement('p');
    note.className = 'cf-lock-note';
    note.textContent = memoryNote(ownerName);
    group.after(note);
  }
  return true;
}

// Member view: the Project's Instructions can't be edited (they carry the privacy instructions).
export function lockInstructions(root, { ownerName }) {
  const doc = root.ownerDocument ?? root;
  const edit = root.querySelector('button[aria-label="Edit instructions"], button[aria-label="Add instructions"]');
  if (!edit) return false;
  installBlocker(doc);
  let row = edit.parentElement;
  for (let i = 0; i < 3 && row && row.querySelectorAll('button').length < 2; i++) row = row.parentElement;
  row = row ?? edit.parentElement;
  row.setAttribute('data-cf-locked', '');
  row.classList.add('cf-locked');
  for (const b of row.querySelectorAll('button')) b.setAttribute('aria-disabled', 'true');
  if (!row.nextElementSibling?.classList.contains('cf-lock-note')) {
    const note = doc.createElement('p');
    note.className = 'cf-lock-note';
    note.textContent = memoryNote(ownerName);
    row.after(note);
  }
  return true;
}
