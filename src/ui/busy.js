// Feedback for every action button: busy while it runs (disabled, spinner, extra clicks ignored),
// and a short toast when it's done or fails.

export function toast(doc, text, { kind = 'good', ms = 3500 } = {}) {
  let region = doc.getElementById('cf-toasts');
  if (!region) {
    region = doc.createElement('div');
    region.id = 'cf-toasts';
    region.setAttribute('aria-live', 'polite');
    doc.body.append(region);
  }
  const t = doc.createElement('div');
  t.className = `cf-toast cf-toast-${kind}`;
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  t.textContent = text;
  region.append(t);
  doc.defaultView.setTimeout(() => t.remove(), ms);
  return t;
}

export function busyButton(doc, text, onClick, className) {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.addEventListener('click', async (e) => {
    if (b.disabled) return;
    b.disabled = true;
    b.classList.add('cf-busy');
    b.setAttribute('aria-busy', 'true');
    try {
      await onClick(e);
    } catch (err) {
      toast(doc, err?.message ?? String(err), { kind: 'error' });
    } finally {
      b.disabled = false;
      b.classList.remove('cf-busy');
      b.removeAttribute('aria-busy');
    }
  });
  return b;
}
