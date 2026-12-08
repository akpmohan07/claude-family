// Small DOM helpers for the console pages.
export function h(doc) {
  const el = (tag, cls, ...kids) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids.flat()) if (k != null) n.append(k);
    return n;
  };
  // kind: 'primary' (main action), 'good' (reactivate), 'warn' (deactivate), 'danger' (delete, leave), or none.
  const button = (text, onClick, kind) => {
    const b = el('button', kind ? `cf-btn cf-${kind}` : 'cf-btn', text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const pill = (text, kind) => el('span', `cf-pill cf-pill-${kind}`, text);
  const chip = (text, dim = false) => el('span', dim ? 'cf-chip cf-dim' : 'cf-chip', text);
  return { el, button, pill, chip };
}

export const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const when = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
