// The double check before a critical action: say what will happen, require "I've told …", then act.
// Resolves true when the action is pressed, false on Cancel or Escape.

export function askConfirm(doc, { title, points, check, action }) {
  return new Promise((resolve) => {
    const el = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const overlay = el('div', 'cf-confirm');
    const card = el('div', 'cf-confirm-card');
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'cf-confirm-title');
    const h = el('h2', null, title);
    h.id = 'cf-confirm-title';
    const list = el('ul');
    for (const p of points) list.append(el('li', null, p));
    const label = el('label', 'cf-confirm-check');
    const tick = el('input');
    tick.type = 'checkbox';
    label.append(tick, el('span', null, check));
    const go = el('button', 'cf-btn cf-danger', action);
    go.type = 'button';
    go.disabled = true;
    const cancel = el('button', 'cf-btn', 'Cancel');
    cancel.type = 'button';
    const buttons = el('div', 'cf-row');
    buttons.append(cancel, go);
    card.append(h, list, label, buttons);
    overlay.append(card);

    const done = (answer) => {
      overlay.remove();
      doc.removeEventListener('keydown', onKey);
      resolve(answer);
    };
    const onKey = (e) => e.key === 'Escape' && done(false);
    tick.addEventListener('change', () => { go.disabled = !tick.checked; });
    go.addEventListener('click', () => done(true));
    cancel.addEventListener('click', () => done(false));
    doc.addEventListener('keydown', onKey);
    doc.body.append(overlay);
    cancel.focus();
  });
}
