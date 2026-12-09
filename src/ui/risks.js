// "Before you share your account": the Owner reads what can go wrong before setting anything up.
import { ownerRisks, risksIntro } from '../lib/copy.js';

export function renderRisks(container, { onContinue, onBack }) {
  const doc = container.ownerDocument;
  const el = (tag, cls, text) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const c = risksIntro();
  const root = el('div', 'cf-risks');
  const list = el('ul', 'cf-risk-list');
  for (const r of ownerRisks()) {
    const li = el('li', 'cf-risk');
    const p = el('p', null, r.body);
    if (r.href) {
      const a = el('a', null, r.linkText);
      a.href = r.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      p.append(' ', a);
    }
    li.append(el('h3', null, r.title), p);
    if (r.helps) {
      const help = el('p', 'cf-risk-helps');
      help.append(el('strong', null, `${risksIntro().helpsLabel} `), r.helps);
      li.append(help);
    }
    list.append(li);
  }
  const box = el('input');
  box.type = 'checkbox';
  box.id = 'cf-risks-ok';
  const label = el('label', 'cf-risks-check', '');
  label.htmlFor = box.id;
  label.append(box, ` ${c.check}`);
  const next = el('button', 'cf-btn cf-primary', c.next);
  next.type = 'button';
  next.disabled = true;
  box.addEventListener('change', () => { next.disabled = !box.checked; });
  next.addEventListener('click', () => onContinue());
  const back = el('button', 'cf-btn', c.back);
  back.type = 'button';
  back.addEventListener('click', () => onBack());
  const row = el('div', 'cf-row');
  row.append(back, next);
  root.append(el('h1', null, c.title), el('p', 'cf-muted', c.sub), list, label, row);
  container.replaceChildren(root);
  return root;
}
