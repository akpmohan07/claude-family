// "The curtain" explainer: five scenes over one room per person, then the agreement.
// Artwork is plain CSS (src/ui/explainer.css), original, no Claude or Anthropic marks.
import { scenes } from '../lib/copy.js';

export function renderExplainer(container, {
  rooms,
  agreement,
  notice = null,
  onAgree,
  reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  autoMs = 4000,
}) {
  const doc = container.ownerDocument;
  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const all = scenes();
  let scene = 1;
  let agreed = false;

  const root = el('section', 'cf-explainer');
  if (reducedMotion) root.classList.add('cf-still');

  const stage = el('div', 'cf-stage');
  stage.append(el('div', 'cf-account', 'One Claude account'), el('div', 'cf-rod'));
  const row = el('div', 'cf-rooms');
  rooms.forEach((r, i) => {
    if (i > 0) {
      const curtain = el('div', 'cf-curtain');
      for (let f = 0; f < 4; f++) curtain.append(el('i', 'cf-fold'));
      row.append(curtain);
    }
    const room = el('div', 'cf-room');
    if (r.self) room.classList.add('cf-self');
    if (r.label == null || r.others) room.classList.add('cf-others');
    const person = el('div', 'cf-person');
    person.append(el('i', 'cf-head'), el('i', 'cf-body'));
    room.append(el('div', 'cf-lamp'), person);
    if (r.label != null) room.append(el('div', 'cf-room-name', r.label));
    for (let k = 0; k < 3; k++) room.append(el('div', 'cf-chatline'));
    row.append(room);
  });
  stage.append(row, el('div', 'cf-phone'), el('div', 'cf-window'), el('div', 'cf-handshake'));

  const words = el('p', 'cf-words');
  words.setAttribute('aria-live', 'polite');
  const dots = el('div', 'cf-dots');
  all.forEach(() => dots.append(el('i')));

  const controls = el('div', 'cf-controls');
  const back = el('button', 'cf-btn', 'Back');
  const next = el('button', 'cf-btn cf-primary', 'Next');
  const replay = el('button', 'cf-btn', 'Replay');
  for (const b of [back, next, replay]) b.type = 'button';
  controls.append(back, next, replay);

  const agreementBox = el('div', 'cf-agreement');
  const list = el('ul');
  const agree = el('button', 'cf-btn cf-primary', 'I agree');
  agree.type = 'button';
  agree.disabled = true;
  const uid = Math.random().toString(36).slice(2, 8);
  // External links open in a new tab, without giving that page a handle on this one.
  const link = (text, href) => {
    const a = el('a', null, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  // An agreement line is plain text, or { text, linkText, href } to add a link after it.
  const boxes = agreement.map((line, i) => {
    const box = el('input');
    box.type = 'checkbox';
    box.id = `cf-agree-${uid}-${i}`;
    const label = el('label', null, typeof line === 'string' ? line : line.text);
    if (typeof line !== 'string' && line.href) label.append(' ', link(line.linkText, line.href));
    label.htmlFor = box.id;
    const li = el('li');
    li.append(box, label);
    list.append(li);
    box.addEventListener('change', () => {
      agree.disabled = agreed || !boxes.every((b) => b.checked);
    });
    return box;
  });
  if (notice) agreementBox.append(el('p', 'cf-notice', `${notice.text} `), list, agree);
  else agreementBox.append(list, agree);
  if (notice) agreementBox.querySelector('.cf-notice').append(link(notice.linkText, notice.href));

  root.append(stage, words, dots, controls, agreementBox);
  container.append(root);

  function show(n) {
    scene = Math.min(Math.max(n, 1), all.length);
    stage.dataset.scene = String(scene);
    words.textContent = all[scene - 1].words;
    [...dots.children].forEach((d, i) => d.classList.toggle('cf-on', i === scene - 1));
    const last = scene === all.length;
    agreementBox.hidden = !last;
    next.hidden = last;
  }

  back.addEventListener('click', () => show(scene - 1));
  next.addEventListener('click', () => show(scene + 1));
  replay.addEventListener('click', () => show(1));
  agree.addEventListener('click', () => {
    if (agreed || !boxes.every((b) => b.checked)) return;
    agreed = true;
    agree.disabled = true;
    onAgree();
  });

  const timer = autoMs > 0 ? setInterval(() => scene < all.length && show(scene + 1), autoMs) : null;
  show(1);

  return {
    destroy() {
      if (timer) clearInterval(timer);
      root.remove();
    },
  };
}
