// Owner view: the trust pause shown before opening a member's Project or chat. Fully opaque.
import { pause } from '../lib/copy.js';

export function showPause(doc, { member, onBack, onOpen }) {
  if (doc.getElementById('cf-pause')) return;
  const c = pause(member.name);
  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const box = el('div');
  box.id = 'cf-pause';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'cf-pause-title');
  const card = el('div', 'cf-pause-card');
  const title = el('h2', null, c.title);
  title.id = 'cf-pause-title';
  card.append(title, ...c.body.map((t) => el('p', null, t)), el('p', 'cf-pause-question', c.question));
  const back = el('button', 'cf-pause-primary', c.back);
  const open = el('button', 'cf-pause-secondary', c.open);
  back.type = open.type = 'button';
  back.addEventListener('click', onBack);
  open.addEventListener('click', onOpen);
  const row = el('div', 'cf-pause-row');
  row.append(back, open);
  card.append(row);
  // An original little character peeking around a curtain: the gentle joke of looking without asking.
  const peek = el('div', 'cf-peek');
  peek.setAttribute('aria-hidden', 'true');
  const peeker = el('div', 'cf-peeker');
  peeker.append(el('i', 'cf-antenna'), el('i', 'cf-eye'), el('i', 'cf-eye'));
  peek.append(peeker, el('div', 'cf-peek-curtain'));
  box.append(peek, card);
  doc.body.append(box);
  back.focus();
}

export function removePause(doc) {
  doc.getElementById('cf-pause')?.remove();
}
