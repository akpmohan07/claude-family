// Small DOM helpers for the console pages. Every button shows a busy state while its action runs.
import { busyButton } from '../busy.js';
export function h(doc) {
  const el = (tag, cls, ...kids) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids.flat()) if (k != null) n.append(k);
    return n;
  };
  // kind: 'primary' (main action), 'good' (reactivate), 'warn' (deactivate), 'danger' (delete, leave), or none.
  const button = (text, onClick, kind) => busyButton(doc, text, onClick, kind ? `cf-btn cf-${kind}` : 'cf-btn');
  const pill = (text, kind) => el('span', `cf-pill cf-pill-${kind}`, text);
  const chip = (text, dim = false) => el('span', dim ? 'cf-chip cf-dim' : 'cf-chip', text);
  return { el, button, pill, chip };
}

export const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const when = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
